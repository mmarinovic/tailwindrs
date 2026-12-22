export const typeWords: [string, string][] = [
  ['text', 'String, or &str as a prop'],
  ['number', 'i32'],
  ['decimal', 'f64'],
  ['boolean', 'bool'],
  ['number[]', 'Vec<i32>'],
  ['text?', 'Option<String>'],
]

export const expressionWords: [string, string][] = [
  ['a === b, a !== b', 'a == b, a != b'],
  ['this.score', 'self.score'],
  ['list.length', 'list.len()'],
  ['`Hi ${name}`', 'format!("Hi {name}")'],
]
