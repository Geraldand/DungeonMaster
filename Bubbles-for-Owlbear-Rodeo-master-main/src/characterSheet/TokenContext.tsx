import React, { createContext, useContext } from "react";
import Token, { CustomAction, CustomSpell } from "@/metadataHelpers/TokenType";

export interface TokenStateContextType {
  token: Token;
  name: string;
  role: "GM" | "PLAYER";
  sheetPermission: string;
  isReadOnly: boolean;
  profBonus: number;
  viewMode: "list" | "grid";
}

export interface TokenDispatchContextType {
  setViewMode: React.Dispatch<React.SetStateAction<"list" | "grid">>;
  updateTokenData: (key: string, value: unknown) => Promise<void>;
  updateMultipleTokenData: (updates: Record<string, unknown>) => Promise<void>;
  updateCompendiumData: (type: "actions" | "spells", data: CustomAction | CustomSpell) => Promise<void>;
  updateTokenObjectKey: (storageKey: string, key: string | number, value: unknown) => Promise<void>;
  // 加入這一行：
  deleteTokenArrayItem: (storageKey: string, itemId: string) => Promise<void>;
}

const TokenStateContext = createContext<TokenStateContextType | undefined>(undefined);
const TokenDispatchContext = createContext<TokenDispatchContextType | undefined>(undefined);

export function TokenProvider({
  children,
  stateValue,
  dispatchValue,
}: {
  children: React.ReactNode;
  stateValue: TokenStateContextType;
  dispatchValue: TokenDispatchContextType;
}) {
  return (
    <TokenStateContext.Provider value={stateValue}>
      <TokenDispatchContext.Provider value={dispatchValue}>
        {children}
      </TokenDispatchContext.Provider>
    </TokenStateContext.Provider>
  );
}

export function useTokenState() {
  const context = useContext(TokenStateContext);
  if (context === undefined) {
    throw new Error("useTokenState must be used within a TokenProvider");
  }
  return context;
}

export function useTokenDispatch() {
  const context = useContext(TokenDispatchContext);
  if (context === undefined) {
    throw new Error("useTokenDispatch must be used within a TokenProvider");
  }
  return context;
}