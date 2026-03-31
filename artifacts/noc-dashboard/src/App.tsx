import { Switch, Route, Router as WouterRouter, useLocation } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useAuth } from "@workspace/replit-auth-web";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import NotFound from "@/pages/not-found";

import { AppLayout } from "@/components/layout";
import Login from "@/pages/Login";
import Dashboard from "@/pages/Dashboard";
import Devices from "@/pages/Devices";
import DeviceDetail from "@/pages/DeviceDetail";
import AiChat from "@/pages/AiChat";
import CommandHistory from "@/pages/CommandHistory";
import Automation from "@/pages/Automation";
import UsersPermissions from "@/pages/UsersPermissions";
import AdminSettings from "@/pages/AdminSettings";
import WorkflowBuilder from "@/pages/WorkflowBuilder";
import DDI from "@/pages/DDI";
import Analytics from "@/pages/Analytics";
import LogForwarding from "@/pages/LogForwarding";
import Reports from "@/pages/Reports";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      refetchOnWindowFocus: false,
    },
  },
});

function ProtectedRoute({ component: Component, adminOnly }: { component: React.ComponentType; adminOnly?: boolean }) {
  const { isAuthenticated, isLoading, user } = useAuth();
  useLocation();

  if (isLoading) {
    return <div className="min-h-screen bg-background flex items-center justify-center font-mono text-primary animate-pulse">VERIFYING_CREDENTIALS...</div>;
  }

  if (!isAuthenticated) {
    return <Login />;
  }

  if (adminOnly && user?.role !== "admin") {
    return (
      <AppLayout>
        <div className="flex flex-col items-center justify-center min-h-[60vh] text-center space-y-4">
          <p className="text-5xl">🔒</p>
          <h2 className="text-2xl font-display font-bold text-destructive">ACCESS_DENIED</h2>
          <p className="text-muted-foreground font-mono text-sm">Admin privileges required to access this page.</p>
          <p className="text-xs text-muted-foreground">Your role: <span className="text-foreground font-medium">{user?.role ?? "unknown"}</span></p>
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <ErrorBoundary>
        <Component />
      </ErrorBoundary>
    </AppLayout>
  );
}

function Router() {
  return (
    <Switch>
      <Route path="/" component={() => <ProtectedRoute component={Dashboard} />} />
      <Route path="/devices" component={() => <ProtectedRoute component={Devices} />} />
      <Route path="/devices/:id" component={() => <ProtectedRoute component={DeviceDetail} />} />
      <Route path="/automation" component={() => <ProtectedRoute component={Automation} />} />
      <Route path="/workflows" component={() => <ProtectedRoute component={WorkflowBuilder} />} />
      <Route path="/ai-agent" component={() => <ProtectedRoute component={AiChat} />} />
      <Route path="/ddi" component={() => <ProtectedRoute component={DDI} />} />
      <Route path="/analytics" component={() => <ProtectedRoute component={Analytics} />} />
      <Route path="/log-forwarding" component={() => <ProtectedRoute component={LogForwarding} />} />
      <Route path="/reports" component={() => <ProtectedRoute component={Reports} />} />
      <Route path="/commands" component={() => <ProtectedRoute component={CommandHistory} />} />
      <Route path="/admin/users" component={() => <ProtectedRoute component={UsersPermissions} adminOnly />} />
      <Route path="/admin/settings" component={() => <ProtectedRoute component={AdminSettings} adminOnly />} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
            <Router />
          </WouterRouter>
          <Toaster />
        </TooltipProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}

export default App;
