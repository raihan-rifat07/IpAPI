import { CopyButton } from "../../components/ui/CopyButton";
import type { EndpointDoc } from "./endpoints";

export function EndpointCard({ endpoint }: { endpoint: EndpointDoc }) {
  return (
    <article className="endpoint-card">
      <div className="endpoint-head">
        <span className="method-badge mono">{endpoint.method}</span>
        <code className="endpoint-path mono">{endpoint.path}</code>
      </div>
      <p className="endpoint-summary">{endpoint.summary}</p>

      {endpoint.params.length > 0 ? (
        <div className="table-wrap">
          <table className="data-table params-table">
            <thead>
              <tr>
                <th scope="col">Parameter</th>
                <th scope="col">In</th>
                <th scope="col">Required</th>
                <th scope="col">Description</th>
              </tr>
            </thead>
            <tbody>
              {endpoint.params.map((param) => (
                <tr key={param.name}>
                  <td className="mono">{param.name}</td>
                  <td>{param.where}</td>
                  <td>{param.required ? "Yes" : "No"}</td>
                  <td>{param.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      <div className="code-block-head">
        <span>Example request</span>
        <CopyButton text={endpoint.exampleRequest} label="Copy" />
      </div>
      <pre className="code-block mono">{endpoint.exampleRequest}</pre>

      <div className="code-block-head">
        <span>Example response</span>
        <CopyButton text={endpoint.exampleResponse} label="Copy" />
      </div>
      <pre className="code-block mono">{endpoint.exampleResponse}</pre>

      {endpoint.notes ? <p className="endpoint-notes">{endpoint.notes}</p> : null}
    </article>
  );
}
