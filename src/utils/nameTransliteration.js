export const NAME_SCRIPT_MAPS = {
  ta: {
    range: /[\u0B80-\u0BFF]/u,
    consonants: { k: '\u0B95', g: '\u0B95', ng: '\u0B99', c: '\u0B9A', ch: '\u0B9A', j: '\u0B9C', nj: '\u0B9E', t: '\u0B9F', d: '\u0B9F', th: '\u0BA4', dh: '\u0BA4', n: '\u0BA9', nn: '\u0BA3', p: '\u0BAA', b: '\u0BAA', m: '\u0BAE', y: '\u0BAF', r: '\u0BB0', l: '\u0BB2', v: '\u0BB5', w: '\u0BB5', zh: '\u0BB4', ll: '\u0BB3', rr: '\u0BB1', s: '\u0BB8', sh: '\u0BB7', h: '\u0BB9', f: '\u0B83\u0BAA', q: '\u0B95', x: '\u0B95\u0BCD\u0BB8' },
    vowels: { a: ['', '\u0B85'], aa: ['\u0BBE', '\u0B86'], i: ['\u0BBF', '\u0B87'], ii: ['\u0BC0', '\u0B88'], ee: ['\u0BC0', '\u0B88'], u: ['\u0BC1', '\u0B89'], uu: ['\u0BC2', '\u0B8A'], oo: ['\u0BC2', '\u0B8A'], e: ['\u0BC6', '\u0B8E'], ae: ['\u0BC7', '\u0B8F'], ai: ['\u0BC8', '\u0B90'], o: ['\u0BCA', '\u0B92'], au: ['\u0BCC', '\u0B94'] },
  },
  ml: {
    range: /[\u0D00-\u0D7F]/u,
    consonants: { k: '\u0D15', g: '\u0D17', ng: '\u0D19', c: '\u0D1A', ch: '\u0D1A', j: '\u0D1C', nj: '\u0D1E', t: '\u0D1F', d: '\u0D21', th: '\u0D24', dh: '\u0D27', n: '\u0D28', nn: '\u0D23', p: '\u0D2A', b: '\u0D2C', m: '\u0D2E', y: '\u0D2F', r: '\u0D30', l: '\u0D32', v: '\u0D35', w: '\u0D35', zh: '\u0D34', ll: '\u0D33', rr: '\u0D31', s: '\u0D38', sh: '\u0D37', h: '\u0D39', f: '\u0D2B', q: '\u0D15', x: '\u0D15\u0D4D\u0D38' },
    vowels: { a: ['', '\u0D05'], aa: ['\u0D3E', '\u0D06'], i: ['\u0D3F', '\u0D07'], ii: ['\u0D40', '\u0D08'], ee: ['\u0D40', '\u0D08'], u: ['\u0D41', '\u0D09'], uu: ['\u0D42', '\u0D0A'], oo: ['\u0D42', '\u0D0A'], e: ['\u0D46', '\u0D0E'], ae: ['\u0D47', '\u0D0F'], ai: ['\u0D48', '\u0D10'], o: ['\u0D4A', '\u0D12'], au: ['\u0D4C', '\u0D14'] },
  },
  hi: {
    range: /[\u0900-\u097F]/u,
    consonants: { k: '\u0915', g: '\u0917', ng: '\u0919', c: '\u091A', ch: '\u091B', j: '\u091C', nj: '\u091E', t: '\u0924', d: '\u0926', th: '\u0925', dh: '\u0927', n: '\u0928', nn: '\u0923', p: '\u092A', b: '\u092C', m: '\u092E', y: '\u092F', r: '\u0930', l: '\u0932', v: '\u0935', w: '\u0935', zh: '\u0933', ll: '\u0933', rr: '\u0921\u093C', s: '\u0938', sh: '\u0936', h: '\u0939', f: '\u092B', q: '\u0915\u093C', x: '\u0915\u094D\u0937' },
    vowels: { a: ['', '\u0905'], aa: ['\u093E', '\u0906'], i: ['\u093F', '\u0907'], ii: ['\u0940', '\u0908'], ee: ['\u0940', '\u0908'], u: ['\u0941', '\u0909'], uu: ['\u0942', '\u090A'], oo: ['\u0942', '\u090A'], e: ['\u0947', '\u090F'], ae: ['\u0947', '\u090F'], ai: ['\u0948', '\u0910'], o: ['\u094B', '\u0913'], au: ['\u094C', '\u0914'] },
  },
  kn: {
    range: /[\u0C80-\u0CFF]/u,
    consonants: { k: '\u0C95', g: '\u0C97', ng: '\u0C99', c: '\u0C9A', ch: '\u0C9B', j: '\u0C9C', nj: '\u0C9E', t: '\u0CA4', d: '\u0CA6', th: '\u0CA5', dh: '\u0CA7', n: '\u0CA8', nn: '\u0CA3', p: '\u0CAA', b: '\u0CAB', m: '\u0CAE', y: '\u0CAF', r: '\u0CB0', l: '\u0CB2', v: '\u0CB5', w: '\u0CB5', zh: '\u0CB3', ll: '\u0CB3', rr: '\u0C31', s: '\u0CB8', sh: '\u0CB6', h: '\u0CB9', f: '\u0CAB', q: '\u0C95', x: '\u0C95\u0CCD\u0CB7' },
    vowels: { a: ['', '\u0C85'], aa: ['\u0CBE', '\u0C86'], i: ['\u0CBF', '\u0C87'], ii: ['\u0CC0', '\u0C88'], ee: ['\u0CC0', '\u0C88'], u: ['\u0CC1', '\u0C89'], uu: ['\u0CC2', '\u0C8A'], oo: ['\u0CC2', '\u0C8A'], e: ['\u0CC6', '\u0C8E'], ae: ['\u0CC7', '\u0C8F'], ai: ['\u0CC8', '\u0C90'], o: ['\u0CCA', '\u0C92'], au: ['\u0CCC', '\u0C94'] },
  },
  te: {
    range: /[\u0C00-\u0C7F]/u,
    consonants: { k: '\u0C15', g: '\u0C17', ng: '\u0C19', c: '\u0C1A', ch: '\u0C1B', j: '\u0C1C', nj: '\u0C1E', t: '\u0C24', d: '\u0C26', th: '\u0C25', dh: '\u0C27', n: '\u0C28', nn: '\u0C23', p: '\u0C2A', b: '\u0C2C', m: '\u0C2E', y: '\u0C2F', r: '\u0C30', l: '\u0C32', v: '\u0C35', w: '\u0C35', zh: '\u0C33', ll: '\u0C33', rr: '\u0C31', s: '\u0C38', sh: '\u0C36', h: '\u0C39', f: '\u0C2B', q: '\u0C15', x: '\u0C15\u0C4D\u0C37' },
    vowels: { a: ['', '\u0C05'], aa: ['\u0C3E', '\u0C06'], i: ['\u0C3F', '\u0C07'], ii: ['\u0C40', '\u0C08'], ee: ['\u0C40', '\u0C08'], u: ['\u0C41', '\u0C09'], uu: ['\u0C42', '\u0C0A'], oo: ['\u0C42', '\u0C0A'], e: ['\u0C46', '\u0C0E'], ae: ['\u0C47', '\u0C0F'], ai: ['\u0C48', '\u0C10'], o: ['\u0C4A', '\u0C12'], au: ['\u0C4C', '\u0C14'] },
  },
};

export function transliterateName(value, language) {
  const script = NAME_SCRIPT_MAPS[language];
  if (!value || !script || script.range.test(value)) return value;
  const input = value.trim();
  if (language === 'ta') {
    const parts = input.split(/(\s+)/u);
    const tamilOverrides = { kumar: '\u0B95\u0BC1\u0BAE\u0BBE\u0BB0\u0BCD' };
    if (parts.some((part) => tamilOverrides[part.toLowerCase()])) {
      return parts.map((part) => tamilOverrides[part.toLowerCase()] || transliterateName(part, language)).join('');
    }
  }
  let output = '';
  let i = 0;
  const keys = Object.keys({ ...script.consonants, ...script.vowels }).sort((a, b) => b.length - a.length);
  while (i < input.length) {
    const char = input[i];
    if (!/[a-z]/i.test(char)) {
      output += char;
      i += 1;
      continue;
    }
    const consonantKey = keys.find((key) => script.consonants[key] && input.slice(i, i + key.length).toLowerCase() === key);
    if (consonantKey) {
      const consonant = script.consonants[consonantKey];
      i += consonantKey.length;
      const vowelKey = keys.find((key) => script.vowels[key] && input.slice(i, i + key.length).toLowerCase() === key);
      if (vowelKey) {
        output += consonant + script.vowels[vowelKey][0];
        i += vowelKey.length;
      } else {
        output += consonant + (i >= input.length || !/[a-z]/i.test(input[i]) ? '\u0BCD' : '');
      }
      continue;
    }
    const vowelKey = keys.find((key) => script.vowels[key] && input.slice(i, i + key.length).toLowerCase() === key);
    if (vowelKey) {
      output += script.vowels[vowelKey][1];
      i += vowelKey.length;
      continue;
    }
    output += char;
    i += 1;
  }
  return output;
}

export function getNameSuggestions(sourceName, primaryName, language) {
  const source = String(sourceName || '').trim();
  const script = NAME_SCRIPT_MAPS[language];
  if (!source || !script || script.range.test(source)) return [];
  const variants = [];
  const softS = source.replace(/s/gi, 'ch');
  const retroflexN = source.replace(/n(?=an$)/i, 'nn');
  if (softS !== source && retroflexN !== source) variants.push(softS.replace(/n(?=an$)/i, 'nn'));
  if (softS !== source) variants.push(softS);
  if (retroflexN !== source) variants.push(retroflexN);
  const longA = source.replace(/a/i, 'aa');
  if (longA !== source) variants.push(longA);
  return [...new Set(variants.map((variant) => transliterateName(variant, language)))]
    .filter((suggestion) => suggestion && suggestion !== primaryName)
    .slice(0, 2);
}
