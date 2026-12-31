// Only ISO date/time with explicit zone or an unambiguous calendar date; local-time guesses stay put.
export function eventEnd(text){
  const source=String(text);
  // A date with a local clock but no explicit offset is ambiguous, including Google Calendar's local-time form.
  const iso=source.match(/\b(20\d{2}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:\d{2}))?)\b/);
  if(!iso){const natural=source.match(/\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+(\d{1,2}),?\s+(20\d{2})\b/i);if(!natural)return null;
    const months=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'],month=months.indexOf(natural[1].slice(0,3).toLowerCase()),day=Number(natural[2]),n=Date.UTC(Number(natural[3]),month,day,23,59,59,999);
    return new Date(n).getUTCMonth()===month&&new Date(n).getUTCDate()===day?n+12*3600000:null;
  }
  if(iso[1].length===10&&source.slice(iso.index+10).match(/^T\d|^\s+\d{1,2}:\d{2}/))return null;
  const dateOnly=iso[1].length===10;
  const n=Date.parse(dateOnly?iso[1]+'T23:59:59.999Z':iso[1]);
  if(!Number.isFinite(n)||new Date(n).toISOString().slice(0,10)!==iso[1].slice(0,10)&&dateOnly)return null;
  return n+(dateOnly?12*3600000:0);
}
