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
        <section className="admin-page admin-error-boundary">
          <div className="form-card admin-error-boundary__card">
            <div className="admin-error-boundary__icon">
              <AlertTriangle size={32} />
            </div>
            <span className="eyebrow admin-error-boundary__label">System Render Error</span>
            <h1 className="admin-error-boundary__title">Admin interface error</h1>
            <p className="admin-error-boundary__desc">
              The administration panel encountered an unexpected rendering error. This error has been logged.
            </p>
            <div className="admin-error-boundary__actions">
              <button 
                type="button" 
                className="button primary" 
                onClick={this.handleReload}
              >
                Reload Interface
              </button>
              <button 
                type="button" 
                className="button ghost" 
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
