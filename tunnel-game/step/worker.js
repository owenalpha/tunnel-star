// Runs the song analysis off the page, so the title screen keeps moving.
importScripts('levels.js', 'analyze.js', 'generate.js');
onmessage = ({ data }) => {
  try { postMessage({ analysis: SongAnalysis.analyze(data.mono, data.rate) }); }
  catch (e) { postMessage({ error: String(e && e.message || e) }); }
};
