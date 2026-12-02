// Contexte global de l'utilisateur connecté (identifiant, nom, rôle).
// Les informations sont relues depuis localStorage au chargement de la page.
// Le jeton est stocké à part, sous la clé « authToken ». Il est lisible par tout script de la page :
// c'est le risque résiduel V11, à remplacer par un cookie HttpOnly dans une version plus robuste.
import React, { createContext, ReactNode, useContext, useState } from "react";
import { toast } from "react-toastify";

interface User {
  id: number;
  username: string;
  role: string; // user | admin
}

interface UserContextType {
  user: User | null;
  setUser: React.Dispatch<React.SetStateAction<User | null>>;
  logout: () => void;
}

const UserContext = createContext<UserContextType | undefined>(undefined);

export const UserProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(() => {
    const storedUser = localStorage.getItem("user");
    return storedUser ? JSON.parse(storedUser) : null;
  });

  const logout = () => {
    setUser(null);
    localStorage.removeItem("user");
    localStorage.removeItem("authToken");
    toast.success("Vous êtes déconnecté.");
  };

  return (
    <UserContext.Provider value={{ user, setUser, logout }}>
      {children}
    </UserContext.Provider>
  );
};

export const useUser = () => {
  const context = useContext(UserContext);
  if (!context) {
    throw new Error("useUser must be used within a UserProvider");
  }
  return context;
};
