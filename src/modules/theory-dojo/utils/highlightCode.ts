export type TokenType =
  | 'keyword'
  | 'string'
  | 'comment'
  | 'tag'
  | 'attr'
  | 'fn'
  | 'number'
  | 'punct'
  | 'plain'
  | 'blank';

export interface CodeToken {
  type: TokenType;
  text: string;
}

const PATTERN =
  /(\/\/.*)|("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')|(__BLANK__)|(<\/?[A-Za-z][\w.]*)|(\b(?:function|return|export|default|const|let|import|from|if|else)\b)|(\b[A-Za-z_]\w*(?=\s*=(?!=)))|(\b[A-Za-z_]\w*(?=\())|(\b\d+\b)|([{}()[\];,.<>/=])/g;

export function tokenizeLine(line: string): CodeToken[] {
  const tokens: CodeToken[] = [];
  const re = new RegExp(PATTERN.source, 'g');
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = re.exec(line))) {
    if (match.index > last) tokens.push({ type: 'plain', text: line.slice(last, match.index) });
    const type: TokenType = match[1]
      ? 'comment'
      : match[2]
      ? 'string'
      : match[3]
      ? 'blank'
      : match[4]
      ? 'tag'
      : match[5]
      ? 'keyword'
      : match[6]
      ? 'attr'
      : match[7]
      ? 'fn'
      : match[8]
      ? 'number'
      : 'punct';
    tokens.push({ type, text: match[0] });
    last = match.index + match[0].length;
    if (match[0].length === 0) re.lastIndex++;
  }
  if (last < line.length) tokens.push({ type: 'plain', text: line.slice(last) });
  return tokens;
}
