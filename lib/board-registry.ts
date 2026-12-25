// Deployment-level public directory, never a per-user watchlist or a URL from a request.
export type SourceKey = `greenhouse:${string}` | `lever:${string}`;
export type Board = {key:SourceKey;company:string;provider:'Greenhouse'|'Lever';board:string};

export function registerBoards(base:readonly Board[],raw:string|undefined):readonly Board[] {
  if (!raw || raw.length>8000) return base;
  try {
    const rows:unknown=JSON.parse(raw);
    if (!Array.isArray(rows) || rows.length>24) return base;
    const all=[...base];
    for (const row of rows) {
      if (!row || typeof row!=='object' || Object.keys(row).sort().join(',')!=='board,company,provider') return base;
      const {board,company,provider}=row;
      if ((provider!=='Greenhouse' && provider!=='Lever') ||
          typeof company!=='string' || company!==company.trim() || !company || company.length>120 ||
          /[<>\p{Cc}\p{Cf}]/u.test(company) || typeof board!=='string' ||
          !/^[a-z0-9][a-z0-9_-]{0,62}$/.test(board)) return base;
      const key:SourceKey=provider==='Greenhouse'?`greenhouse:${board}`:`lever:${board}`;
      if (all.some(s=>s.key===key)) return base;
      all.push({key,company,provider,board});
    }
    return all;
  } catch {return base;}
}
