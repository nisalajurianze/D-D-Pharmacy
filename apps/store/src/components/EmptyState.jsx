import React from "react";
import { Link } from "react-router-dom";

/**
 * Reusable premium Empty State component with inline SVG illustration.
 * @param {string} title - Heading text
 * @param {string} description - Small description text
 * @param {string} [buttonText] - Action button text
 * @param {string} [buttonLink] - Action button route link
 * @param {'cart' | 'wishlist' | 'notifications' | 'chat' | 'box'} [illustrationType='box'] - Visual style
 */
export function EmptyState({
  title,
  description,
  buttonText,
  buttonLink,
  illustrationType = "box"
}) {
  const renderIllustration = () => {
    switch (illustrationType) {
      case "cart":
        return (
          <svg className="empty-illustration" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
            <circle cx="9" cy="21" r="1" />
            <circle cx="20" cy="21" r="1" />
            <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
            <path d="M12 9h4M14 7v4" strokeLinecap="round" />
          </svg>
        );
      case "wishlist":
        return (
          <svg className="empty-illustration" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
          </svg>
        );
      case "notifications":
        return (
          <svg className="empty-illustration" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 0 1-3.46 0" />
          </svg>
        );
      case "chat":
        return (
          <svg className="empty-illustration" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
          </svg>
        );
      case "box":
      default:
        return (
          <svg className="empty-illustration" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
            <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
            <line x1="12" y1="22.08" x2="12" y2="12" />
          </svg>
        );
    }
  };

  return (
    <div className="illustrated-empty-state">
      <div className="illustration-wrapper">
        {renderIllustration()}
      </div>
      <h2>{title}</h2>
      <p>{description}</p>
      {buttonText && buttonLink && (
        <Link className="button primary" to={buttonLink}>
          {buttonText}
        </Link>
      )}
    </div>
  );
}
export default EmptyState;
