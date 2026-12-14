import type { ReactNode } from "react";
import { ThemeProvider } from "./ThemeContext";
import { LanguageProvider } from "./LanguageContext";
import { AuthProvider } from "../../features/auth/context/AuthContext";
import { CartProvider } from "../../features/cart/context/CartContext";
import { NotificationsProvider } from "../../features/notifications/context/NotificationsContext";

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider>
      <LanguageProvider>
        <AuthProvider>
          <NotificationsProvider>
            <CartProvider>{children}</CartProvider>
          </NotificationsProvider>
        </AuthProvider>
      </LanguageProvider>
    </ThemeProvider>
  );
}

export default AppProviders;
