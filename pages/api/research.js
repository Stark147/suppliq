// pages/api/research.js
// 1. Hits PubMed API (free, no key) to get real published studies
// 2. Sends studies to Anthropic for intelligent analysis

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();

  const { supplement } = req.body;
  if (!supplement?.trim()) return res.status(400).json({ error: 'No supplement name provided' });

  const name = supplement.trim();

  try {
    // Step 1: Search PubMed for studies
    const searchUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&term=${encodeURIComponent(name + '[Title/Abstract]')}&retmax=15&retmode=json&sort=relevance`;
    const searchRes = await fetch(searchUrl);
    const searchData = await searchRes.json();
    const ids = searchData.esearchresult?.idlist || [];

    let studies = [];

    if (ids.length > 0) {
      // Step 2: Fetch study summaries from PubMed
      const summaryUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&id=${ids.slice(0,10).join(',')}&retmode=json`;
      const summaryRes = await fetch(summaryUrl);
      const summaryData = await summaryRes.json();

      studies = ids.slice(0, 10).map(id => {
        const doc = summaryData.result?.[id];
        if (!doc) return null;
        const authors = (doc.authors || []).slice(0, 3).map(a => a.name).join(', ');
        return {
          id,
          title: doc.title || 'Untitled Study',
          authors: authors || 'Unknown Authors',
          journal: doc.fulljournalname || doc.source || 'Unknown Journal',
          year: doc.pubdate ? doc.pubdate.split(' ')[0] : 'N/A',
          url: `https://pubmed.ncbi.nlm.nih.gov/${id}/`,
        };
      }).filter(Boolean);
    }

    // Step 3: Build context for AI
    const studyContext = studies.length > 0
      ? studies.map((s, i) => `${i+1}. "${s.title}" — ${s.authors} (${s.year}, ${s.journal})`).join('\n')
      : 'No specific PubMed studies found for this search.';

    // Step 4: Call Anthropic API for comprehensive analysis
    const aiRes = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': process.env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 1500,
        system: `You are SupplIQ, a scientific supplement research assistant. You provide accurate, evidence-based information about supplements based on published research. Be precise and scientific but clear to understand. Never make wild claims. Always note if evidence is limited.

Respond ONLY in this exact JSON format with no other text:
{
  "overview": "2-3 sentence overview of what this supplement is and where it comes from",
  "primaryEffects": [
    {"effect": "effect name", "strength": "Strong/Moderate/Weak/Insufficient", "description": "1-2 sentence explanation"},
    {"effect": "effect name", "strength": "Strong/Moderate/Weak/Insufficient", "description": "1-2 sentence explanation"},
    {"effect": "effect name", "strength": "Strong/Moderate/Weak/Insufficient", "description": "1-2 sentence explanation"}
  ],
  "dosage": {
    "typical": "typical dose range",
    "timing": "when to take it",
    "form": "best form to take (powder, capsule, etc)"
  },
  "sideEffects": ["side effect 1", "side effect 2", "side effect 3"],
  "verdict": {
    "rating": "Strong Evidence / Moderate Evidence / Weak Evidence / Mixed Evidence / Insufficient Evidence",
    "summary": "2-3 sentence honest verdict on whether this supplement is worth taking and for whom",
    "bestFor": "who benefits most from this supplement"
  },
  "safetyNotes": "Any important safety information, interactions, or warnings in 1-2 sentences"
}`,
        messages: [{
          role: 'user',
          content: `Analyze the supplement: "${name}"

Here are real PubMed studies found for this supplement:
${studyContext}

Provide a comprehensive analysis in the exact JSON format specified.`
        }]
      }),
    });

    const aiData = await aiRes.json();

    if (aiData.error) {
      return res.status(500).json({ error: 'AI analysis failed: ' + aiData.error.message });
    }

    let analysis = null;
    const rawText = aiData.content?.[0]?.text || '';

    try {
      // Strip any markdown fences just in case
      const clean = rawText.replace(/```json|```/g, '').trim();
      analysis = JSON.parse(clean);
    } catch {
      // Fallback if JSON parse fails
      analysis = { overview: rawText, primaryEffects: [], verdict: { rating: 'See overview', summary: rawText, bestFor: 'N/A' }, dosage: {}, sideEffects: [], safetyNotes: '' };
    }

    return res.status(200).json({
      supplement: name,
      totalStudies: searchData.esearchresult?.count || 0,
      studies,
      analysis,
    });

  } catch (err) {
    console.error('Research API error:', err);
    return res.status(500).json({ error: 'Research failed. Check your connection and try again.' });
  }
}
