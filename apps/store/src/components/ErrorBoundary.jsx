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
        <section className="page section-shell error-boundary">
          <div className="form-card error-boundary__card">
            <div className="error-boundary__icon">
              <AlertTriangle size={32} />
            </div>
            <span className="eyebrow error-boundary__label">Uncaught Render Error</span>
            <h1 className="error-boundary__title">Something went wrong</h1>
            <p className="error-boundary__desc">
              Our storefront encountered an unexpected error. This has been logged, and we are working on it.
            </p>
            <div className="error-boundary__actions">
              <button 
                type="button" 
                className="button primary" 
                onClick={this.handleReload}
              >
                Reload Page
              </button>
              <button 
                type="button" 
                className="button ghost" 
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
