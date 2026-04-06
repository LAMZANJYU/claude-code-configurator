import { useState } from "react";
import { AppLayout } from "@/components/layout/AppLayout";
import { ProviderSelector } from "@/components/providers/ProviderSelector";
import { StatusPanel } from "@/components/dashboard/StatusPanel";
import { Toaster } from "@/components/ui/sonner";

function App() {
  const [refreshKey, setRefreshKey] = useState(0);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <AppLayout>
        <div className="flex flex-col gap-6">
          <StatusPanel refreshKey={refreshKey} />
          <ProviderSelector onApplied={() => setRefreshKey((k) => k + 1)} />
        </div>
      </AppLayout>
      <Toaster />
    </div>
  );
}

export default App;
