import * as bootstrap from 'bootstrap';
import ambienceUrl from './assets/ambience.mp4';
import 'bootstrap/dist/css/bootstrap.min.css';
import * as chemistryChallenge from './domain/chemistry/challenge';
import * as chemistryDescribe from './domain/chemistry/describe';
import * as chemistryIndicator from './domain/chemistry/indicator';
import * as chemistryMixture from './domain/chemistry/mixture';
import * as chemistryResolve from './domain/chemistry/resolve';
import * as chemistryRules from './domain/chemistry/rules';
import * as session from './domain/session';
import * as persistence from './domain/persistence';
import * as experimentActions from './domain/experiment-actions';
import * as apparatus from './domain/apparatus';
import './styles/legacy/00-main.css';
import './styles/legacy/10-bench-art.css';
import './styles/legacy/20-visual-refresh.css';
import './styles/legacy/30-a11y-fix.css';
import './styles/legacy/40-mobile-polish.css';
import './styles/legacy/50-apparatus.css';
import legacyApp from './legacy/legacy-app.ts?raw';

const runtime = globalThis as typeof globalThis & {
  bootstrap: typeof bootstrap;
  chemistry: Record<string, unknown>;
  session: typeof session;
  persistence: typeof persistence;
  experimentActions: typeof experimentActions;
  apparatus: typeof apparatus;
};
runtime.bootstrap = bootstrap;
runtime.session = session;
runtime.persistence = persistence;
runtime.experimentActions = experimentActions;
runtime.apparatus = apparatus;
runtime.chemistry = {
  ...chemistryChallenge,
  ...chemistryDescribe,
  ...chemistryIndicator,
  ...chemistryMixture,
  ...chemistryResolve,
  ...chemistryRules,
};

const ambience = document.querySelector<HTMLVideoElement>('#ambience');
const source = ambience?.querySelector('source');
if (source) source.src = ambienceUrl;

const legacyScript = document.createElement('script');
legacyScript.textContent = legacyApp;
document.body.append(legacyScript);
