import { useEffect, useMemo, useRef, useState } from "react";
import GridLayout, { useContainerWidth, type Compactor, type LayoutItem } from "react-grid-layout";
import { applyChange, EngineError, type Change, type Context } from "../engine/decision.ts";
import { askGemini } from "../engine/gemini.ts";
import { askLocal } from "../engine/local.ts";
import { getLayout, place, settle, VIEW_COLS, withLayout, type Item, type View } from "../lib/grid.ts";
import { CATALOG, type Box } from "../lib/schema.ts";
import { isCanvasKey, loadApiKey, loadCanvas, saveApiKey, saveCanvas } from "../lib/storage.ts";
import { BoxFrame, type BoxState } from "./BoxFrame.tsx";
import { Dock, type Notice } from "./Dock.tsx";
import { Settings } from "./Settings.tsx";

const EXAMPLES = ["15 Ocak saat 9'daki final sınavıma geri sayım koy", "Bugünkü yapılacaklarım", "İstanbul hava durumu"];
const YES = /^(evet|olur|tamam)[.!]?$/iu;
const YES_KEEP = /^(sakla|kaydet)[.!]?$/iu;
const YES_DELETE = /^sil[.!]?$/iu;
const NO = /^(hayır|yok|olmaz|vazgeç|istemiyorum)[.!]?$/iu;

/** Onay bekleyen değişiklik. `boxes` değişikliğin uygulanmış hâlidir; onaylanana kadar kaydedilmez. */
type Draft = { boxes: Box[]; focusId: string; action: Change["action"] };
type Message = { tone: Notice["tone"]; text: string; undo?: Box };

const questionFor = (action: Change["action"]) => (action === "delete" ? "Sileyim mi?" : action === "create" ? "Saklayayım mı?" : "Böyle saklayayım mı?");

export function Wall({ user, onLogout }: { user: string; onLogout: () => void }) {
  const [loaded] = useState(() => loadCanvas(user));
  const [boxes, setBoxes] = useState(loaded.boxes);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [message, setMessage] = useState<Message | null>(
    loaded.dropped ? { tone: "error", text: "Kayıttaki bazı kutular bozuktu, onları açamadım. Ham kayıt tarayıcında yedeklendi." } : null,
  );
  const [pending, setPending] = useState<Context["pending"]>(null);
  const [targetId, setTargetId] = useState<string | null>(null);
  const [pinnedId, setPinnedId] = useState<string | null>(null);
  const [apiKey, setApiKey] = useState(() => loadApiKey(user));
  const [busy, setBusy] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [moving, setMoving] = useState(false);
  const request = useRef<AbortController | null>(null);

  // Genişlik ölçülmeden çizilmez; yoksa kutular açılışta varsayılan 1280 pikselden yerine kayar.
  const { width, containerRef, mounted } = useContainerWidth({ measureBeforeMount: true });
  const view: View = width < 700 ? "narrow" : "wide";
  const shown = draft?.boxes ?? boxes;
  const target = shown.find((b) => b.id === targetId) ?? null;

  // Yanıt beklerken tuval değişmiş olabilir; istek bitince güncel hâl buradan okunur.
  const live = useRef({ boxes, draft });
  live.current = { boxes, draft };

  const firstRun = useRef(true);
  useEffect(() => {
    if (firstRun.current) {
      firstRun.current = false;
      return;
    }
    if (!saveCanvas(user, boxes)) setMessage({ tone: "error", text: "Tarayıcı kaydetmeye izin vermedi. Sayfayı yenilersen son değişiklikler kaybolur." });
  }, [boxes, user]);

  // Aynı tuval başka sekmede değişirse burada da güncellenir.
  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (!isCanvasKey(user, event.key)) return;
      setBoxes(loadCanvas(user).boxes);
      setDraft(null);
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [user]);
  useEffect(() => () => request.current?.abort(), []);

  const focusId = draft?.focusId;
  useEffect(() => {
    if (focusId) document.getElementById(`kutu-${focusId}`)?.scrollIntoView({ block: "center" });
  }, [focusId]);

  /** Kutunun içinden gelen değişiklik (madde işaretleme gibi). Önizleme açıksa ona da işlenir, yoksa onayda kaybolurdu. */
  function patch(id: string, change: (box: Box) => Box) {
    const apply = (list: Box[]) => list.map((b) => (b.id === id ? change(b) : b));
    setBoxes(apply);
    setDraft((d) => d && { ...d, boxes: apply(d.boxes) });
  }

  function remove(box: Box) {
    setBoxes((list) => list.filter((b) => b.id !== box.id));
    setTargetId((id) => (id === box.id ? null : id));
    setMessage({ tone: "info", text: `“${box.def.title}” silindi.`, undo: box });
  }

  function restore(box: Box) {
    setBoxes((list) => {
      const all = [...list.filter((b) => b.id !== box.id), box];
      return withLayout(all, settle(getLayout(all, "wide")), "wide");
    });
    setMessage(null);
  }

  function keep() {
    const current = live.current.draft;
    if (!current) return;
    const box = current.boxes.find((b) => b.id === current.focusId);
    setDraft(null);
    setTargetId(null);
    setPending(null);
    if (current.action === "delete") {
      if (box) remove(box);
      return;
    }
    setBoxes(current.boxes);
    setPinnedId(current.focusId);
    setMessage({ tone: "info", text: "Sakladım. Başka ne koyalım?" });
  }

  function discard() {
    const was = live.current.draft?.action;
    setDraft(null);
    setPending(null);
    setMessage({ tone: "info", text: was === "delete" ? "Silmedim, duruyor." : was === "create" ? "Tamam, saklamadım." : "Tamam, eskisi gibi bıraktım." });
  }

  async function submit(text: string): Promise<boolean> {
    const start = live.current;
    const yes = start.draft && (YES.test(text) || (start.draft.action === "delete" ? YES_DELETE : YES_KEEP).test(text));
    if (yes) return keep(), true;
    if (start.draft && NO.test(text)) return discard(), true;

    // Açık önizleme varken yazılan istek, önizlemedeki kutuyu iyileştirir.
    const open = start.draft?.action === "delete" ? null : start.draft;
    const ctx: Context = {
      now: new Date(),
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      boxes: open?.boxes ?? start.boxes,
      view,
      focusId: open?.focusId ?? targetId,
      pending,
    };
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    try {
      const decision = apiKey ? await askGemini(text, ctx, apiKey, { signal: controller.signal }) : askLocal(text, ctx);
      if (decision.action === "ask") {
        setPending({ request: pending ? `${pending.request} ${text}` : text, question: decision.message });
        setMessage({ tone: "ask", text: decision.message });
        return true;
      }
      setPending(null);
      if (decision.action === "reject") {
        setMessage({ tone: "error", text: decision.message });
        return false;
      }

      const now = live.current;
      const refines = decision.action !== "create" && now.draft?.action !== "delete" && decision.id === now.draft?.focusId;
      if (refines && decision.action === "delete" && now.draft?.action === "create") return discard(), true;
      const base = refines && decision.action !== "delete" ? now.draft!.boxes : now.boxes;
      if (decision.action !== "create" && !base.some((b) => b.id === decision.id)) {
        setMessage({ tone: "error", text: "O kutu artık tuvalde yok." });
        return false;
      }
      const next = applyChange(base, decision, view, ctx.now);
      setDraft({ ...next, action: refines && decision.action !== "delete" ? now.draft!.action : decision.action });
      setMessage(decision.message ? { tone: "info", text: decision.message } : null);
      return true;
    } catch (error) {
      if (!(error instanceof EngineError)) console.error(error);
      else if (error.detail) console.warn(`[${error.code}] ${error.detail}`);
      setMessage({ tone: "error", text: error instanceof EngineError ? error.message : "Beklenmeyen bir hata oldu. Tuvalin duruyor, yeniden deneyebilirsin." });
      return false;
    } finally {
      request.current = null;
      setBusy(false);
    }
  }

  // Sürüklerken öteki kutular hareketin başındaki yerlerinden hesaplanır: üstlerinden geçip gidince geri dönerler.
  const gesture = useRef<{ id: string; start: Item[] } | null>(null);
  const compactor = useMemo<Compactor>(
    () => ({
      type: null,
      allowOverlap: false,
      compact(layout) {
        const g = gesture.current;
        if (!g) return settle(layout);
        const from = new Map(g.start.map((r) => [r.i, r]));
        return settle(layout.map((l) => (l.i === g.id ? l : { ...l, x: from.get(l.i)?.x ?? l.x, y: from.get(l.i)?.y ?? l.y })), g.id);
      },
    }),
    [],
  );
  const layout = getLayout(shown, view);
  const begin = (_: unknown, item: LayoutItem | null) => {
    if (item) gesture.current = { id: item.i, start: layout };
    setMoving(true);
  };
  const finish = (result: readonly LayoutItem[]) => {
    gesture.current = null;
    setMoving(false);
    const rects = result.map(({ i, x, y, w, h }) => ({ i, x, y, w, h }));
    if (draft) setDraft({ ...draft, boxes: withLayout(draft.boxes, rects, view) });
    else setBoxes(withLayout(boxes, rects, view));
  };
  const nudge = (id: string, dx: number, dy: number, dw: number, dh: number) => {
    const r = layout.find((item) => item.i === id)!;
    setBoxes(place(boxes, id, { x: r.x + dx, y: r.y + dy, w: r.w + dw, h: r.h + dh }, view));
  };

  const stateOf = (id: string): BoxState => {
    if (id === draft?.focusId) return draft.action === "delete" ? "leaving" : "preview";
    return id === pinnedId ? "just-pinned" : "pinned";
  };
  const actions = draft
    ? [
        { label: draft.action === "delete" ? "Evet, sil" : "Evet, sakla", run: keep, primary: true },
        { label: "Hayır", run: discard },
      ]
    : message?.undo && [{ label: "Geri al", run: () => restore(message.undo!) }];
  const notice: Notice | null =
    message || draft ? { tone: message?.tone ?? "info", text: message?.text ?? "", question: draft ? questionFor(draft.action) : undefined, actions: actions || undefined } : null;
  const empty = shown.length === 0;

  return (
    <div className="wall" data-moving={moving}>
      <header className="top">
        <span className="wordmark">{empty ? "" : "Bomboş"}</span>
        <nav aria-label="Hesap">
          <span className="who">{user}</span>
          <button className="btn quiet" onClick={() => setSettingsOpen(true)}>Ayarlar</button>
          <button className="btn quiet" onClick={onLogout}>Çıkış</button>
        </nav>
      </header>
      <main ref={containerRef} aria-label="Tuval">
        {mounted && !empty && (
          <GridLayout
            width={width}
            layout={layout.map((r) => {
              const { minW, minH } = CATALOG[shown.find((b) => b.id === r.i)!.def.type];
              const free = !draft || (r.i === draft.focusId && draft.action !== "delete");
              return { ...r, minW: Math.min(minW, VIEW_COLS[view]), minH, maxH: 12, isDraggable: free, isResizable: free };
            })}
            gridConfig={{ cols: VIEW_COLS[view], rowHeight: 56, margin: [14, 14], containerPadding: [0, 14] }}
            dragConfig={{ handle: ".box-head, .pin", cancel: ".tools" }}
            resizeConfig={{ handles: ["se"] }}
            compactor={compactor}
            onDragStart={begin}
            onResizeStart={begin}
            onDragStop={finish}
            onResizeStop={finish}
          >
            {shown.map((box) => (
              <div key={box.id} id={`kutu-${box.id}`}>
                <BoxFrame
                  box={box}
                  state={stateOf(box.id)}
                  selected={box.id === targetId}
                  onDef={(def) => patch(box.id, (b) => ({ ...b, def }))}
                  onRun={(run) => patch(box.id, ({ run: _old, ...b }) => (run ? { ...b, run } : b))}
                  onEdit={() => { setTargetId(box.id); setPending(null); setMessage(null); }}
                  onDelete={() => remove(box)}
                  onNudge={(...by) => nudge(box.id, ...by)}
                />
              </div>
            ))}
          </GridLayout>
        )}
        {empty && <h1 className="wordmark huge">Bomboş</h1>}
      </main>
      <Dock
        notice={notice}
        busy={busy}
        hasKey={Boolean(apiKey)}
        target={target && !draft ? { title: target.def.title, clear: () => setTargetId(null) } : null}
        examples={empty ? EXAMPLES : null}
        onSubmit={submit}
        onCancel={() => request.current?.abort()}
        onOpenSettings={() => setSettingsOpen(true)}
      />
      {settingsOpen && (
        <Settings
          apiKey={apiKey}
          onClose={() => setSettingsOpen(false)}
          onSave={(key) => {
            setApiKey(key);
            if (!saveApiKey(user, key)) setMessage({ tone: "error", text: "Anahtar kaydedilemedi, yalnızca bu oturumda çalışacak." });
          }}
        />
      )}
    </div>
  );
}
