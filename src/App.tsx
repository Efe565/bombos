import { useState } from "react";
import { Login } from "./components/Login.tsx";
import { Wall } from "./components/Wall.tsx";
import { currentUser, logout } from "./lib/auth.ts";

export function App() {
  const [user, setUser] = useState(currentUser);
  if (!user) return <Login onLogin={setUser} />;
  return (
    <Wall
      key={user}
      user={user}
      onLogout={() => {
        logout();
        setUser(null);
      }}
    />
  );
}
