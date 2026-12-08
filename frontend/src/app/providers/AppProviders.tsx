import type { ReactNode } from "react";
import { ThemeProvider } from "./ThemeContext";
import { LanguageProvider } from "./LanguageContext";
import { AuthProvider } from "../../features/auth/context/AuthContext";
import { BranchProvider } from "../../features/branches/context/BranchContext";
import { CartProvider } from "../../features/cart/context/CartContext";

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider>
      <LanguageProvider>
        <AuthProvider>
          <BranchProvider>
            <CartProvider>{children}</CartProvider>
          </BranchProvider>
        </AuthProvider>
      </LanguageProvider>
    </ThemeProvider>
  );
}

export default AppProviders;
