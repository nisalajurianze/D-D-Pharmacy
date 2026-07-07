import { ResourceTable } from "../components/ResourceTable.jsx";

export function ResourcePage({ section }) {
  return (
    <section className="admin-page">
      <div className="page-header">
        <span className="eyebrow">{section.key}</span>
        <h1>{section.label}</h1>
        <p>{section.description}</p>
      </div>
      <ResourceTable section={section} />
    </section>
  );
}
