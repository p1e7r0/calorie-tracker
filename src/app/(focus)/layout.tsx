import { Suspense } from "react";
import { ForegroundRefresh } from "@/components/app-shell/foreground-refresh";

export default function FocusLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="app-viewport">
      <Suspense fallback={null}>
        <ForegroundRefresh />
      </Suspense>
      <main className="mx-auto flex min-h-0 w-full max-w-md flex-1 flex-col px-4 pt-safe">{children}</main>
    </div>
  );
}
