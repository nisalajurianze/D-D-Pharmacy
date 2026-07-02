import React from "react";
import { AlertTriangle } from "lucide-react";

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error("ErrorBoundary caught an uncaught admin rendering error:", error, errorInfo);
  }

  handleReload = () => {
    window.location.reload();
  };

  handleGoHome = () => {
    this.setState({ hasError: false, error: null });
    window.location.href = "/admin/dashboard";
  };

  render() {
    if (this.state.hasError) {
      return (
        <section className="admin-page" style={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: "80vh", textAlign: "center", padding: "20px" }}>
          <div className="form-card" style={{ maxWidth: 500, padding: "40px 24px", display: "flex", flexDirection: "column", alignItems: "center", background: "var(--bg-2)", border: "1px solid var(--border)", borderRadius: "12px", boxShadow: "0 4px 20px rgba(0, 0, 0, 0.05)" }}>
            <div 
              style={{
                width: 64,
                height: 64,
                borderRadius: "50%",
                background: "rgba(239, 68, 68, 0.1)",
                color: "#ef4444",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                marginBottom: 20
              }}
            >
              <AlertTriangle size={32} />
            </div>
            <span className="eyebrow" style={{ color: "#ef4444", textTransform: "uppercase", fontSize: "0.75rem", letterSpacing: "1px", fontWeight: "bold" }}>System Render Error</span>
            <h1 style={{ fontSize: "1.8rem", margin: "8px 0", color: "var(--text)" }}>Admin interface error</h1>
            <p style={{ color: "var(--muted)", marginBottom: 24, fontSize: "0.95rem", lineHeight: "1.5" }}>
              The administration panel encountered an unexpected rendering error. This error has been logged.
            </p>
            <div style={{ display: "flex", gap: 12, width: "100%" }}>
              <button 
                type="button" 
                className="button primary" 
                style={{ flex: 1, padding: "12px 20px", height: "auto" }} 
                onClick={this.handleReload}
              >
                Reload Interface
              </button>
              <button 
                type="button" 
                className="button ghost" 
                style={{ flex: 1, padding: "12px 20px", height: "auto" }} 
                onClick={this.handleGoHome}
              >
                Go to Dashboard
              </button>
            </div>
          </div>
        </section>
      );
    }

    return this.props.children;
  }
}
