/* ---- built-in examples (also the starting point for your own: download one from the list) ---- */
/* embed() is resolved by build.mjs: each becomes a string literal (or an array of them, for a folder). */
const PLUG_DOC=embed('plugin-api/doc.js');            // the header of the starter template
const PLUG_EXAMPLES=embed('plugins/');                // one string per file, in file-name order; [0] is the template's body
const PLUG_TEMPLATE=()=>'// @ts-check\n'+PLUG_DOC+'\n'+PLUG_EXAMPLES[0]
  .replace("export default {","/** @type {import('./replimat').Plugin} */\nexport default {")
  .replace("id: 'example.spacer'","id: 'me.my-part'").replace("name: 'Spacer',\n  category: 'Hardware'","name: 'My part',\n  category: 'My parts'").replace("author: 'Replimat'","author: ''").replace("version: '2.0.0'","version: '0.1.0'");
const PLUG_DTS=embed('plugin-api/replimat.d.ts');

