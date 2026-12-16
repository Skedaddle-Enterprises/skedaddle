import ConnectionGraphScene from './ConnectionGraphScene';
import Reveal from './Reveal';

const NODE_ROWS = [
  ['individuals', 'households', 'organizations'],
  ['locations', 'experiences', 'outcomes'],
  ['trust signals', 'satisfaction scores'],
  ['retention effects', 'repeat contact'],
];
const NODE_LABELS = NODE_ROWS.flat();

export default function ConnectionGraph() {
  return (
    <section className="graph-section" id="graph">
      <div className="graph-inner">
        <Reveal className="graph-card">
          <div>
            <div className="graph-label">Connection Graph™</div>
            <h2>
              The part you never see, <br />
              but always <br />
              feel.
            </h2>
            <p>
              Every attended experience, satisfaction signal, and retained relationship feeds a
              proprietary graph that makes Skedaddle smarter and harder to copy over time. The
              data advantage compounds with every user.
            </p>
            <div className="graph-insight">
              <p>
                &quot;Families matched via outdoor activities show 3× retention vs. dining-only
                events.&quot; — the graph learns this and shifts future coordination accordingly.
              </p>
            </div>
          </div>
          <div className="graph-nodes">
            <p className="graph-nodes-label">Graph nodes &amp; edges</p>
            <ConnectionGraphScene labels={NODE_LABELS} />
          </div>
        </Reveal>
      </div>
    </section>
  );
}
