import { useTheme } from "next-themes";
import { Toaster as Sonner, type ToasterProps } from "sonner";

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme();

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster group"
      style={
        {
          "--normal-bg": "#ffffff",
          "--normal-text": "#111827",
          "--normal-border": "rgba(17, 24, 39, 0.12)",
        } as React.CSSProperties
      }
      toastOptions={{
        style: {
          background: "#ffffff",
          color: "#111827",
          border: "1px solid rgba(17, 24, 39, 0.12)",
          boxShadow: "0 12px 30px rgba(17, 24, 39, 0.12)",
        },
      }}
      {...props}
    />
  );
};

export { Toaster };
