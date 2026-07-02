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
    console.error("ErrorBoundary caught an uncaught rendering error:", error, errorInfo);
  }

  handleReload = () => {
    window.location.reload();
  };

  handleGoHome = () => {
    this.setState({ hasError: false, error: null });
    window.location.href = "/";
  };

  render() {
    if (this.state.hasError) {
      return (
        <section className="page section-shell" style={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: "80vh", textAlign: "center" }}>
          <div className="form-card" style={{ maxWidth: 500, padding: "40px 24px", display: "flex", flexDirection: "column", alignItems: "center" }}>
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
            <span className="eyebrow" style={{ color: "#ef4444" }}>Uncaught Render Error</span>
            <h1 style={{ fontSize: "1.8rem", margin: "8px 0" }}>Something went wrong</h1>
            <p style={{ color: "var(--muted)", marginBottom: 24, fontSize: "0.95rem", lineHeight: "1.5" }}>
              Our storefront encountered an unexpected error. This has been logged, and we are working on it.
            </p>
            <div style={{ display: "flex", gap: 12, width: "100%" }}>
              <button 
                type="button" 
                className="button primary" 
                style={{ flex: 1 }} 
                onClick={this.handleReload}
              >
                Reload Page
              </button>
              <button 
                type="button" 
                className="button ghost" 
                style={{ flex: 1 }} 
                onClick={this.handleGoHome}
              >
                Go to Home
              </button>
            </div>
          </div>
        </section>
      );
    }

    return this.props.children;
  }
}
