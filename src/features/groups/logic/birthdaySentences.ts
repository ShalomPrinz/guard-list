import type { MessageLine } from '../../../shared/types'

/** What a sentence can mention. The private note is not here, so it never gets into a message. */
export interface SentenceFacts {
  name: string
  group: string
  habit: string
  age?: number
}

type Sentence = (facts: SentenceFacts) => string

/** A line of its own for the group's name, under what it signs. */
const signed = (text: string, group: string) => (group ? `${text}\n${group}` : text)

/**
 * The ready wordings. None may tell a gender: only second-person forms spelled the same for both
 * (שלך, לך, אותך, איתך), never עליך or בלעדיך. A habit is free text, a noun, a verb or a phrase, so
 * it always stands alone, after a colon or before a question mark or a full stop.
 */
export const SENTENCES: Record<MessageLine['kind'], Sentence[]> = {
  opening: [
    ({ name, age }) =>
      age ? `🎂 ${name}, מזל טוב ליום הולדת ${age}!` : `🎂 ${name}, מזל טוב ליום ההולדת!`,
    ({ name, age }) => (age ? `🎉 יום הולדת ${age} שמח, ${name}!` : `🎉 יום הולדת שמח, ${name}!`),
    ({ name, age }) =>
      age
        ? `🎈 ${name}, מי היה מאמין שכבר ${age}? מזל טוב!`
        : `🎈 ${name}, איזה כיף שהגיע היום שלך. מזל טוב!`,
    ({ name, age }) =>
      age ? `🎁 ${name}, היום חוגגים לך ${age}. מזל טוב!` : `🎁 ${name}, היום חוגגים לך. מזל טוב!`,
  ],
  habit: [
    ({ habit }) => `😄 עברה עוד שנה, ודבר אחד לא השתנה: ${habit}.`,
    ({ habit }) => `🏆 הקטגוריה: ${habit}. המקום הראשון שלך, בלי תחרות.`,
    ({ habit }) => `📝 בתעודת הזהות שלך היה צריך להיות כתוב: ${habit}.`,
    ({ habit }) => `😎 ${habit}? אצלנו זה כבר השם השני שלך.`,
    ({ habit }) => `🎬 כשיעשו סרט על החיים שלך, כבר יש לנו שם: ${habit}.`,
    ({ habit }) => `🧩 חידה: ${habit}. כולם זיהו אותך בשנייה.`,
    ({ habit }) => `👕 חייבים להדפיס לך חולצה עם הכיתוב: ${habit}.`,
    ({ habit }) => `🔎 מה הכי מזוהה איתך? ${habit}. בלי לחשוב פעמיים.`,
  ],
  general: [
    () => '☀️ שתהיה לך שנה טובה, עם הרבה צחוק ומעט שמירות.',
    () => '🤝 כיף שיש אותך איתנו.',
    () => '😴 מאחלים לך הרבה שעות שינה ואפס הקפצות.',
    () => '✨ שכל מה שרצית יקרה השנה, ואפילו קצת יותר.',
    () => '🌙 איתך גם שמירה בארבע בבוקר עוברת מהר.',
    () => '🏠 שיהיו לך השנה הרבה שבתות בבית ואוכל טוב.',
    () => '🍰 היום קודם עוגה, וכל השאר אחר כך.',
  ],
  closing: [
    ({ group }) => (group ? `אוהבים, ${group} ❤️` : 'אוהבים ❤️'),
    ({ group }) => signed('שיהיה לך יום מושלם 🎉', group),
    ({ group }) => (group ? `חיבוק גדול, ${group} 🤗` : 'חיבוק גדול 🤗'),
    ({ group }) => signed('עד מאה ועשרים! 🥂', group),
    () => 'אוהבים אותך ❤️',
  ],
}
