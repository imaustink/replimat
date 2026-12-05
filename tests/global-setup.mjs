/* rebuild dist/index.html before every run, so the tests never see a stale build */
import { build } from '../build.mjs';
export default () => { build(); };
