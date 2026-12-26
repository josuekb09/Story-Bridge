// In-memory versions of the Nebius tables, for tests. Same methods as the two real stores.
export function nebiusTables(store = {}) {
  const keeps = [], translations = new Map(), embeddings = new Map(), bridges = new Map();
  return Object.assign(store, {
    nebius: { keeps, translations, embeddings, bridges },
    async getStoryTranslation(id, field, target) { return translations.get(`${id}|${field}|${target}`) || null; },
    async saveStoryTranslation(row) { translations.set(`${row.story_id}|${row.field}|${row.target}`, structuredClone(row)); return true; },
    async listKeeps(ids) { return keeps.filter(row => ids.includes(row.story_id)).sort((a, b) => a.sort - b.sort); },
    async replaceKeeps(id, list) { for (let index = keeps.length - 1; index >= 0; index--) if (keeps[index].story_id === id) keeps.splice(index, 1); list.forEach((keep, sort) => keeps.push({ story_id: id, ...keep, sort })); return true; },
    async listEmbeddings() { return [...embeddings.values()]; },
    async saveEmbedding(row) { embeddings.set(row.story_id, structuredClone(row)); return true; },
    async getBridge(id) { return bridges.get(id) || null; },
    async saveBridge(row) { const { hidden: _hidden, ...rest } = row; bridges.set(row.from_id, { hidden: false, ...bridges.get(row.from_id), ...rest }); return true; },
    async setBridgeHidden(id, hidden) { const row = bridges.get(id); if (!row) return false; row.hidden = hidden; return true; },
  });
}
