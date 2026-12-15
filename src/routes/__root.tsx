import { createRootRoute, HeadContent, Outlet, Scripts } from "@tanstack/react-router";
import { AuthProvider } from "@/lib/auth/provider";
import { BootScreen } from "@/components/boot-screen";
import { PreviewHostBridge } from "@/components/preview-host-bridge";
import appCss from "../styles.css?url";

const APP_NAME = "MyHotClone";

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { title: APP_NAME },
      { name: "description", content: "MyHotClone — messages, the way you already text." },
      { name: "theme-color", content: "#fd5d09" },
    ],
    links: [
      { rel: "icon", type: "image/png", href: "/logo.png?v=3" },
      { rel: "stylesheet", href: appCss },
      { rel: "manifest", href: "/__grok/manifest.webmanifest" },
      { rel: "apple-touch-icon", href: "/__grok/icon-180.png" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap",
      },
    ],
  }),
  component: () => (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var t=localStorage.getItem("kupidz-theme");if(t!=="dark"&&t!=="light"){var m=document.cookie.match(/(?:^|; )kupidz-theme=(light|dark)/);t=m&&m[1]||"dark"}if(t!=="light")document.documentElement.classList.add("dark");var c=localStorage.getItem("kupidz-app");if(c==="red"||c==="blue"||c==="green"||c==="orange")document.documentElement.dataset.app=c}catch(e){}`,
          }}
        />
        <HeadContent />
      </head>
      <body>
        <PreviewHostBridge />
        <AuthProvider>
          <BootScreen />
          <Outlet />
        </AuthProvider>
        <Scripts />
      </body>
    </html>
  ),
});
