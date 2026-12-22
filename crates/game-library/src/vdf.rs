//! Reader for Valve's KeyValues text format (`libraryfolders.vdf`,
//! `appmanifest_*.acf`): `"key" "value"` pairs and `"key" { … }` blocks.

#[derive(Debug, PartialEq, Eq)]
pub enum Value {
    Text(String),
    Block(Vec<(String, Value)>),
}

impl Value {
    pub fn get(&self, key: &str) -> Option<&Value> {
        match self {
            Value::Block(items) => items
                .iter()
                .find(|(k, _)| k.eq_ignore_ascii_case(key))
                .map(|(_, v)| v),
            Value::Text(_) => None,
        }
    }

    pub fn text(&self) -> Option<&str> {
        match self {
            Value::Text(s) => Some(s),
            Value::Block(_) => None,
        }
    }

    pub fn entries(&self) -> &[(String, Value)] {
        match self {
            Value::Block(items) => items,
            Value::Text(_) => &[],
        }
    }
}

enum Token {
    Text(String),
    Open,
    Close,
}

fn tokens(src: &str) -> Vec<Token> {
    let mut out = Vec::new();
    let mut chars = src.chars().peekable();
    while let Some(c) = chars.next() {
        match c {
            '{' => out.push(Token::Open),
            '}' => out.push(Token::Close),
            '"' => {
                let mut s = String::new();
                while let Some(c) = chars.next() {
                    match c {
                        '"' => break,
                        '\\' => match chars.next() {
                            Some('n') => s.push('\n'),
                            Some('t') => s.push('\t'),
                            Some(e) => s.push(e),
                            None => break,
                        },
                        c => s.push(c),
                    }
                }
                out.push(Token::Text(s));
            }
            '/' if chars.peek() == Some(&'/') => {
                for c in chars.by_ref() {
                    if c == '\n' {
                        break;
                    }
                }
            }
            _ => {}
        }
    }
    out
}

/// Steam's files nest three or four levels deep.
const MAX_DEPTH: usize = 32;

/// Parse a document. Malformed input yields whatever could be read.
pub fn parse(src: &str) -> Value {
    let mut stack: Vec<(String, Vec<(String, Value)>)> = Vec::new();
    let mut current: Vec<(String, Value)> = Vec::new();
    let mut key: Option<String> = None;
    for token in tokens(src) {
        match (token, key.take()) {
            (Token::Text(k), None) => key = Some(k),
            (Token::Text(v), Some(k)) => current.push((k, Value::Text(v))),
            // Dropping a very deep tree would overflow the stack.
            (Token::Open, _) if stack.len() >= MAX_DEPTH => break,
            (Token::Open, k) => {
                stack.push((k.unwrap_or_default(), std::mem::take(&mut current)));
            }
            (Token::Close, _) => {
                if let Some((k, mut parent)) = stack.pop() {
                    parent.push((k, Value::Block(std::mem::take(&mut current))));
                    current = parent;
                }
            }
        }
    }
    while let Some((k, mut parent)) = stack.pop() {
        parent.push((k, Value::Block(std::mem::take(&mut current))));
        current = parent;
    }
    Value::Block(current)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_nested_blocks_and_escapes() {
        let v = parse(
            r#""libraryfolders"
            {
                // comment
                "0" { "path" "C:\\Program Files (x86)\\Steam" "apps" { "570" "123" } }
                "1" { "path" "D:\\Hry" }
            }"#,
        );
        let folders = v.get("LibraryFolders").unwrap();
        assert_eq!(folders.entries().len(), 2);
        assert_eq!(
            folders.get("0").unwrap().get("path").unwrap().text(),
            Some(r"C:\Program Files (x86)\Steam")
        );
        assert_eq!(
            folders.get("1").unwrap().get("path").unwrap().text(),
            Some(r"D:\Hry")
        );
    }

    #[test]
    fn survives_malformed_input() {
        parse("}}}{{{\"a");
        parse(&"{".repeat(200_000));
        assert_eq!(
            parse(r#""AppState" { "name" "X""#)
                .get("AppState")
                .unwrap()
                .get("name")
                .unwrap()
                .text(),
            Some("X")
        );
    }
}
