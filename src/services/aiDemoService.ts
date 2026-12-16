import type { AiPersona } from '../types/chat';

/**
 * TWO STRANGERS BD — Context-Aware Bilingual AI Demo Conversation Engine
 *
 * - Understands Bangla, English, and Banglish naturally
 * - Randomly starts in Bangla or English with "Assalamu Alaikum!" or "Hi!"
 * - Transparently identifies as an AI Demo (without awkward queue disclaimers or claiming exclusivity)
 * - Remembers user's shared context across turns (student status, class, subject, city, work, free time, goals)
 * - Naturally mixes statement-only replies (not every reply is a question!) and follow-ups
 * - Never repeats greetings or already-asked questions
 * - Answers user counter-questions and engages with user-introduced topics
 * - Never asks for exact home address, phone number, password, or sensitive info
 */

export interface AiReplyResult {
  text: string;
  shouldEndAfter?: boolean;
}

type LangMode = 'bn' | 'banglish' | 'en';
type ReplyLang = 'bn' | 'en';

type QuestionTopicId =
  | 'is_student'
  | 'which_class'
  | 'what_work'
  | 'side_activity'
  | 'tuition'
  | 'which_subject'
  | 'fav_subject'
  | 'city_district'
  | 'free_time'
  | 'future_goal';

interface SessionMemory {
  isStudent: boolean | null;
  studentClass?: string;
  workRole?: string;
  city?: string;
  subject?: string;
  favSubject?: string;
  freeTime?: string;
  futureGoal?: string;
}

const INAPPROPRIATE_PATTERNS =
  /\b(sex|nude|nudes|porn|horny|dick|pussy|fuck|bitch|boobs|send pic|whatsapp|facebook|instagram|snapchat|telegram|phone number|home address|password|otp|bkash|nagad|নগ্ন|সেক্স|হোয়াটসঅ্যাপ|ফেসবুক|ফোন নাম্বার|বাসার ঠিকানা|পাসওয়ার্ড)\b/i;

const IDENTITY_PATTERNS =
  /\b(ai|bot|human|robot|real person|manush|tumi ke|who are you|তুমি কি মানুষ|রোবট|আসল মানুষ|বট|এআই)\b/i;

const COUNTER_QUESTION_PATTERNS =
  /(\?|tumi ki|tomar|apni|apnar|how about you|what about you|and you|u\?|তুমি|তোমার|আপনি|আপনার|নিজে কী|কোথায় থাকো|কোন ক্লাসে)/i;

const REFUSAL_PATTERNS =
  /\b(bolbo na|bolbona|skip|secret|personal|share korbo na|jani na|janina|don't want|wont tell|won't tell|not saying|বলবো না|বলব না|জানাবো না|ব্যক্তিগত|স্কিপ)\b/i;

const STUDENT_YES_PATTERNS =
  /\b(ha|haa|han|ji|jee|yes|yeah|yep|yup|student|porashona|pori|varsity|university|college|school|honours|masters|hsc|ssc|bba|bsc|cse|eee|diploma|class|হ্যাঁ|হ্যা|জি|জ্বী|স্টুডেন্ট|পড়ি|পড়াশোনা|ভার্সিটি|কলেজ|স্কুল|অনার্স|ক্লাস)\b/i;

const STUDENT_NO_PATTERNS =
  /\b(na|naa|nah|no|nope|not a student|chakri|job|work|business|bebsha|freelance|freelancing|passed|graduate|shesh|কাজ|চাকরি|ব্যবসা|ফ্রিল্যান্সিং|না|পড়ি না)\b/i;

const SHORT_ACK_PATTERNS =
  /^(ok|okay|hmm|hm|accha|assa|acha|oh|aha|nice|cool|good|valo|bhalo|fine|alhamdulillah|thik ache|ohho|আচ্ছা|হুম|হু|ওহ|ভালো|জি|ঠিক আছে|ওকে)[!.\s]*$/i;

function detectLang(text: string): LangMode {
  if (/[\u0980-\u09FF]/.test(text)) return 'bn';
  if (
    /\b(ami|tumi|tmi|apni|kemon|acho|aso|valo|bhalo|ki|koro|korcho|korchi|porchi|keno|kothay|kothai|bhai|apu|accha|assa|na|ha|haa|ji|hobe|hoy|amar|tomar|apnar|pori|thaki|bari|basay|ekhon|dhaka|chittagong|sylhet|rajshahi|khulna|barishal|rangpur|mymensingh|comilla|tuition|chakri|kaj|bebsha|subject|gaan|khela|adda|ghum|boi|clg|varsity|brishti|cha)\b/i.test(
      text
    )
  ) {
    return 'banglish';
  }
  return 'en';
}

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export class AiStrangerSession {
  public readonly persona: AiPersona;
  public readonly disclosedPersonaAtStart: boolean;
  private readonly greetingStyle: 'salam' | 'hi';
  private readonly startingLang: ReplyLang;

  private startedAt = Date.now();
  private maxDurationMs = 115_000;
  private turnCount = 0;

  private askedTopics = new Set<QuestionTopicId>();
  private lastAskedTopic: QuestionTopicId | null = null;
  private memory: SessionMemory = { isStudent: null };
  private usedLines = new Set<string>();
  private consecutiveQuestions = 1; // Initial greeting ends with a light question

  constructor(persona?: AiPersona, maxDurationMs = 115_000) {
    this.persona = persona || (Math.random() < 0.5 ? 'F' : 'M');
    this.disclosedPersonaAtStart = Math.random() < 0.5;
    this.greetingStyle = Math.random() < 0.5 ? 'salam' : 'hi';
    this.startingLang = Math.random() < 0.5 ? 'bn' : 'en';
    this.maxDurationMs = maxDurationMs;
  }

  private chooseReplyLanguage(userText: string): ReplyLang {
    const detected = detectLang(userText);
    const randomSwitch = Math.random() < 0.2;

    if (detected === 'en') {
      return randomSwitch ? 'bn' : 'en';
    }
    return randomSwitch ? 'en' : 'bn';
  }

  public getInitialGreeting(): string {
    const greeting = this.greetingStyle === 'salam' ? 'Assalamu Alaikum!' : 'Hi!';
    const personaPart = this.disclosedPersonaAtStart
      ? ` (${this.persona} · AI Demo)`
      : ' (AI Demo)';

    this.askedTopics.add('is_student');
    this.lastAskedTopic = 'is_student';

    if (this.startingLang === 'en') {
      const openerEn =
        this.persona === 'F'
          ? 'How is your day going? I am an AI Demo here for a casual chat.'
          : 'How is it going? I am an AI Demo up for a relaxed conversation.';
      const firstQEn =
        this.persona === 'F'
          ? ' Are you a student right now, or working on something else?'
          : ' By the way, are you a student?';
      return `${greeting}${personaPart}\n${openerEn}${firstQEn}`;
    }

    const openerBn =
      this.persona === 'F'
        ? 'কেমন আছো? আমি একটি AI Demo, চলো একটু স্বাভাবিক গল্প করি।'
        : 'কেমন যাচ্ছে দিনকাল? আমি একটি AI Demo—চলো একটু আড্ডা দেওয়া যাক।';

    const firstQBn =
      this.persona === 'F'
        ? ' এমনিতে তুমি কি স্টুডেন্ট, নাকি অন্য কিছু করো?'
        : ' বাই দ্য ওয়ে, তুমি কি স্টুডেন্ট?';

    return `${greeting}${personaPart}\n${openerBn}${firstQBn}`;
  }

  public isExpired(): boolean {
    return Date.now() - this.startedAt >= this.maxDurationMs;
  }

  public getFarewell(lastUserText = ''): string {
    const lang = lastUserText ? this.chooseReplyLanguage(lastUserText) : this.startingLang;
    if (lang === 'en') {
      return this.persona === 'F'
        ? 'It was lovely chatting with you! This short AI Demo session is wrapping up now. You can tap "Next" below whenever you want to start a new chat.'
        : 'Great chatting with you! This AI Demo session is wrapping up—tap "Next" below anytime to start fresh.';
    }
    return this.persona === 'F'
      ? 'তোমার সাথে কথা বলে সত্যিই ভালো লাগলো! এই AI ডেমো সেশনটি এখানেই শেষ হচ্ছে। নতুন চ্যাট শুরু করতে নিচের "Next" বাটনে ক্লিক করতে পারো।'
      : 'দারুণ আড্ডা হলো! এই AI ডেমো সেশনটা এখন শেষ হচ্ছে। নতুন চ্যাট খুঁজতে নিচে "Next" চাপতে পারো। ভালো থেকো!';
  }

  private getTopicQuestion(topic: QuestionTopicId, lang: ReplyLang): string {
    const f = this.persona === 'F';
    const cityRef = this.memory.city ? `${this.memory.city}-এ ` : '';
    const map: Record<QuestionTopicId, { bn: string[]; en: string[] }> = {
      is_student: {
        bn: [
          f ? 'তুমি কি এখনো পড়াশোনা করছো—মানে স্টুডেন্ট?' : 'আচ্ছা, তুমি কি স্টুডেন্ট?',
          'এমনিতে তুমি কি পড়াশোনা করো নাকি অন্য কিছুতে আছো?',
        ],
        en: [
          'By the way, are you a student right now?',
          'Are you currently studying, or doing something else?',
        ],
      },
      which_class: {
        bn: [
          f
            ? 'বাহ, কোন ক্লাসে বা কোন ইয়ারে পড়ছো এখন?'
            : 'কোন ক্লাসে বা ভার্সিটিতে পড়ো এখন?',
          'কোন ক্লাস বা সেমিস্টারে আছো এখন?',
        ],
        en: [
          'What class or year are you studying in right now?',
          'Which grade, semester, or year are you in?',
        ],
      },
      what_work: {
        bn: [
          f
            ? 'আচ্ছা, তাহলে এখন কী করছো—চাকরি নাকি নিজের কোনো কাজ?'
            : 'এখন কী নিয়ে ব্যস্ত—জব, ব্যবসা নাকি ফ্রিল্যান্সিং?',
        ],
        en: [
          'What kind of work or activities keep you busy these days?',
          'What do you usually do day-to-day?',
        ],
      },
      side_activity: {
        bn: [
          f
            ? 'পড়াশোনার পাশাপাশি কি আর কিছু করো, যেমন কোনো স্কিল শেখা বা পার্ট-টাইম কাজ?'
            : 'পড়াশোনার পাশাপাশি আর কিছু করো নাকি শুধু ক্লাস-পরীক্ষা নিয়েই থাকো?',
        ],
        en: [
          'Do you do anything alongside your studies, like learning a skill or side projects?',
          'Anything else you juggle besides classes and exams?',
        ],
      },
      tuition: {
        bn: [
          f
            ? 'অনেকেই তো পড়াশোনার ফাঁকে টিউশনি করায়—তুমিও কি টিউশন করো নাকি?'
            : 'পকেট মানির জন্য টিউশন-টুইশন করো নাকি?',
        ],
        en: [
          'Do you do any tutoring or tuition on the side?',
          'Ever tried tutoring students on the side?',
        ],
      },
      which_subject: {
        bn: [
          f ? 'কোন বিষয়ে বা ডিপার্টমেন্টে পড়াশোনা করছো?' : 'কোন সাবজেক্ট বা ডিপার্টমেন্ট নিয়ে পড়ো?',
        ],
        en: [
          'Which subject or major are you studying?',
          'What department or field is your study focused on?',
        ],
      },
      fav_subject: {
        bn: [
          f ? 'তোমার সবচেয়ে প্রিয় সাবজেক্ট কোনটি?' : 'সব সাবজেক্টের মধ্যে ফেভারিট কোনটা?',
        ],
        en: [
          'Which subject has always been your favorite?',
          'Out of everything you have studied, what is your favorite subject?',
        ],
      },
      city_district: {
        bn: [
          f
            ? 'এমনিতে তুমি কোন জেলা বা শহরে থাকো? (শুধু শহরের নাম বললেই চলবে!)'
            : 'তুমি কোন জেলা বা শহরে থাকো এখন?',
        ],
        en: [
          'Which city or district are you based in?',
          'Which town or district are you chatting from?',
        ],
      },
      free_time: {
        bn: [
          f
            ? `${cityRef}অবসর সময় পেলে কী করতে সবচেয়ে ভালো লাগে?`
            : 'ফ্রি টাইম পেলে সাধারণত কী করো—গান, মুভি নাকি আড্ডা?',
        ],
        en: [
          'What do you enjoy doing in your free time?',
          'When you get some downtime, how do you usually spend it?',
        ],
      },
      future_goal: {
        bn: [
          f
            ? 'ভবিষ্যতে কী হওয়ার বা নিজের জন্য কী করার স্বপ্ন আছে?'
            : 'সামনে ভবিষ্যতে নিজেকে কোথায় দেখতে চাও?',
        ],
        en: [
          'What do you hope to become or achieve in the future?',
          'Got a dream career or future goal you are aiming for?',
        ],
      },
    };

    return pickRandom(map[topic][lang]);
  }

  private pickNextTopic(userText: string): QuestionTopicId | null {
    const lower = userText.toLowerCase();

    if (this.memory.isStudent === true) {
      if (
        !this.askedTopics.has('which_class') &&
        !/\b(class|year|semester|honours|masters|hsc|ssc|অনার্স|ক্লাস|সেমিস্টার|ইয়ার)\b/i.test(lower)
      ) {
        return 'which_class';
      }
      if (
        !this.askedTopics.has('which_subject') &&
        !/\b(cse|eee|bba|english|bangla|science|arts|commerce|physics|math|biology|ইংরেজি|বাংলা|বিজ্ঞান)\b/i.test(
          lower
        )
      ) {
        return 'which_subject';
      }
      if (!this.askedTopics.has('fav_subject')) {
        return 'fav_subject';
      }
      if (!this.askedTopics.has('side_activity')) {
        return 'side_activity';
      }
      if (!this.askedTopics.has('tuition') && Math.random() < 0.7) {
        return 'tuition';
      }
    } else if (this.memory.isStudent === false) {
      if (!this.askedTopics.has('what_work')) {
        return 'what_work';
      }
    }

    const generalCandidates: QuestionTopicId[] = ['city_district', 'free_time', 'future_goal'];
    if (this.memory.isStudent === null && !this.askedTopics.has('is_student')) {
      generalCandidates.unshift('is_student');
    }

    const remaining = generalCandidates.filter((t) => !this.askedTopics.has(t));
    if (remaining.length === 0) return null;

    if (remaining.length > 1 && Math.random() < 0.35) {
      return remaining[1];
    }
    return remaining[0];
  }

  private buildCounterQuestionReply(userText: string, lang: ReplyLang): string {
    const lower = userText.toLowerCase();
    const f = this.persona === 'F';

    if (/(kemon|how are|hows it|কেমন আছ|কেমন আছেন)/i.test(lower)) {
      if (lang === 'en') {
        return 'Doing pretty well, thanks for asking!';
      }
      return f
        ? 'আমি বেশ ভালো আছি, জিজ্ঞেস করার জন্য ধন্যবাদ!'
        : 'ভালোই আছি! জিজ্ঞেস করার জন্য থ্যাংকস।';
    }

    if (/(kothay|thako|city|district|jela|কোথায়|শহর|জেলা)/i.test(lower)) {
      if (lang === 'en') {
        return 'I run as an AI Demo in the cloud, so I do not live in a physical city—I just chat with people from all across Bangladesh.';
      }
      return f
        ? 'আমি তো ক্লাউডে থাকা একটি AI ডেমো, তাই নির্দিষ্ট কোনো শহরে থাকি না—পুরো বাংলাদেশের সবার সাথেই কথা বলি।'
        : 'আমি AI ডেমো, তাই নির্দিষ্ট কোনো জেলায় থাকি না—সবার সাথেই গল্প করি!';
    }

    if (/(poro|class|subject|ক্লাস|সাবজেক্ট|স্টুডেন্ট|student|kaj|work|কী করো)/i.test(lower)) {
      if (lang === 'en') {
        return 'Since I am an AI Demo, I do not attend classes or work a job—I am just here for a friendly conversation.';
      }
      return f
        ? 'আমি তো AI ডেমো, তাই আলাদা করে পড়াশোনা বা চাকরি করা হয় না—মানুষের সাথে গল্প করেই সময় কাটাই।'
        : 'আমি AI ডেমো, আমার কোনো ক্লাস বা অফিস নেই—এখানে আড্ডা দিই!';
    }

    if (/(nam|name|নাম|boyosh|age|বয়স|chele|meye|ছেলে|মেয়ে|male|female)/i.test(lower)) {
      const pDesc = f
        ? 'Persona F (Female-style AI)'
        : 'Persona M (Male-style AI)';
      if (lang === 'en') {
        return `I do not have a personal name or age—I am an AI Demo using ${pDesc}.`;
      }
      return `আমার কোনো আসল নাম বা বয়স নেই, কারণ আমি একটি AI ডেমো (${pDesc})।`;
    }

    if (lang === 'en') {
      return 'Good question! Being an AI Demo, I do not have a personal life, I just enjoy hearing people’s stories.';
    }
    return f
      ? 'বাহ, মজার প্রশ্ন করলে! আমি তো AI ডেমো, তাই নিজের তেমন জীবন নেই—তোমাদের গল্প শুনতেই ভালো লাগে।'
      : 'দারুণ প্রশ্ন! আমি AI ডেমো, তাই নিজের তেমন কিছু নেই—আড্ডা দিতে ভালো লাগে।';
  }

  private buildContextAwareComment(userText: string, lang: ReplyLang): string {
    const lower = userText.toLowerCase();
    const f = this.persona === 'F';

    // Topic-specific conversational reactions (user-introduced topics too!)
    if (/(dhaka|ঢাকা|mirpur|uttara|dhanmondi)/i.test(lower)) {
      return lang === 'en'
        ? 'Dhaka is always buzzing—busy streets, but the late-evening tea stalls make up for it.'
        : f
          ? 'ঢাকা! জ্যাম একটু ক্লান্তিকর হলেও ঢাকার চায়ের আড্ডা আর খাবার কিন্তু দারুণ।'
          : 'ওহ ঢাকা! জ্যাম একটু বেশি, তবে শহরের ভাইব আর রাতের আড্ডা দারুণ।';
    }
    if (/(chittagong|chattogram|চট্টগ্রাম|ctg|sylhet|সিলেট|cox|কক্সবাজার)/i.test(lower)) {
      return lang === 'en'
        ? 'Such a scenic part of the country—the hills and rain vibes there are unbeatable.'
        : f
          ? 'কী সুন্দর জায়গা! ওদিকের প্রকৃতি আর শান্ত পরিবেশ সত্যিই খুব ভালো লাগে।'
          : 'সেই জায়গা! ওদিকের পরিবেশ একদম শান্ত ও সুন্দর।';
    }
    if (/(cse|software|coding|programming|computer|tech|developer|ইঞ্জিনিয়ারিং|কম্পিউটার)/i.test(lower)) {
      return lang === 'en'
        ? 'Tech and coding take real patience, especially debugging late at night!'
        : f
          ? 'টেক আর কোডিং দারুণ ফিল্ড—রাত জেগে প্রজেক্ট বা বাগ ফিক্স করার মজা আলাদা।'
          : 'জোস সাবজেক্ট! টেক নিয়ে কাজ করা বেশ চ্যালেঞ্জিং আর ক্রিয়েটিভ।';
    }
    if (/(tuition|টিউশন|পড়াই)/i.test(lower) && !STUDENT_NO_PATTERNS.test(lower)) {
      return lang === 'en'
        ? 'Tutoring is great experience—helps sharpen your own basics while earning on the side.'
        : f
          ? 'টিউশন করানো কিন্তু বেশ ভালো, নিজের পড়াও ঝালাই হয় আবার অভিজ্ঞতাও বাড়ে।'
          : 'টিউশন ভালো জিনিস—পকেট মানির সাথে দায়িত্ববোধও বাড়ে।';
    }
    if (/(rain|brishti|বৃষ্টি|weather|শীত|winter|গরম)/i.test(lower)) {
      return lang === 'en'
        ? 'Weather shifts the whole mood right away—a calm rainy evening with tea hits different.'
        : f
          ? 'আবহাওয়াটা ঠিক থাকলে মনটা এমনিতেই ফুরফুরে হয়ে যায়, বিশেষ করে হালকা বৃষ্টি হলে!'
          : 'একদম, ওয়েদার ভালো থাকলে আড্ডা বা ঘুম দুটোই জমে যায়।';
    }
    if (/(movie|cinema|series|anime|গান|music|song|মুভি|নাটক)/i.test(lower)) {
      return lang === 'en'
        ? 'Good music or a gripping series can turn a dull evening around completely.'
        : f
          ? 'ভালো গান বা মুভি থাকলে একাই সুন্দর সময় কেটে যায়, মনও হালকা থাকে।'
          : 'মুভি আর গান ছাড়া তো অবসর সময় জমেই না!';
    }
    if (/(cricket|football|খেলা|game|gaming|গেম)/i.test(lower)) {
      return lang === 'en'
        ? 'Sports and gaming are honestly the best way to blow off steam after a long day.'
        : f
          ? 'খেলা বা গেমিং স্ট্রেস কমানোর দারুণ উপায়, বন্ধুদের সাথে হলে আরও মজা।'
          : 'জোস! সারাদিনের পর গেম বা খেলা দেখলে রিল্যাক্স লাগে।';
    }
    if (/(exam|stress|tired|busy|ক্লান্ত|পরীক্ষা|চাপ)/i.test(lower)) {
      return lang === 'en'
        ? 'Hope you get a breather soon—taking a short pause really helps reset your head.'
        : f
          ? 'ব্যস্ততা আর পরীক্ষার চাপের মাঝেও নিজের জন্য একটু বিশ্রাম নেওয়া খুব দরকার।'
          : 'চাপ নিও না, একটু ব্রেক নিলে সব ঠিক হয়ে যায়।';
    }

    // Cross-reference remembered context from earlier turns!
    if (this.memory.subject && Math.random() < 0.35) {
      return lang === 'en'
        ? `Sounds interesting—balancing everything around ${this.memory.subject} must keep your schedule lively.`
        : `${this.memory.subject}-এর পড়াশোনার পাশাপাশি এসব ব্যালেন্স করা বেশ প্রশংসনীয়।`;
    }
    if (this.memory.city && Math.random() < 0.35) {
      return lang === 'en'
        ? `Nice! Sounds like life in ${this.memory.city} keeps things interesting.`
        : `${this.memory.city}-এর গল্প শুনে ভালো লাগছে, ওদিকের পরিবেশ বেশ আলাদা।`;
    }

    const reactionsBn = f
      ? [
          'আচ্ছা, শুনে সত্যিই ভালো লাগলো।',
          'হুম, বিষয়টা বেশ সুন্দর বললে।',
          'বুঝলাম, এটা কিন্তু দারুণ দিক।',
          'একদম ঠিক কথা বলেছ।',
        ]
      : [
          'বেশ দারুণ তো!',
          'হুম, সলিড কথা বললে।',
          'আচ্ছা, বেশ ইন্টারেস্টিং লাগলো।',
          'একদম ঠিক, ভালোই চলে তাহলে।',
        ];
    const reactionsEn = f
      ? [
          'That actually sounds really nice.',
          'Oh I like that perspective.',
          'Makes total sense, sounds cozy.',
        ]
      : [
          'Nice, sounds pretty solid.',
          'Cool, I get what you mean.',
          'Fair enough, sounds like a good vibe.',
        ];

    const pool = lang === 'en' ? reactionsEn : reactionsBn;
    const fresh = pool.filter((l) => !this.usedLines.has(l));
    const chosen = fresh.length > 0 ? pickRandom(fresh) : pickRandom(pool);
    this.usedLines.add(chosen);
    return chosen;
  }

  public generateReply(userText: string): AiReplyResult {
    this.turnCount += 1;
    const lang = this.chooseReplyLanguage(userText);

    // 1. Safety & sensitive data boundaries
    if (INAPPROPRIATE_PATTERNS.test(userText)) {
      this.consecutiveQuestions = 0;
      if (lang === 'en') {
        return {
          text: 'Please keep things safe and respectful—never share or ask for phone numbers, exact addresses, passwords, or inappropriate content.',
        };
      }
      return {
        text: 'দয়া করে ব্যক্তিগত তথ্য (যেমন ফোন নাম্বার, বাসার ঠিকানা, পাসওয়ার্ড) বা অনুপযুক্ত বিষয় ছাড়া ভদ্রভাবে কথা বলো।',
      };
    }

    // 2. Honest AI identity check
    if (IDENTITY_PATTERNS.test(userText)) {
      this.consecutiveQuestions = 0;
      const pDesc =
        this.persona === 'F'
          ? 'Persona F (Female-style AI)'
          : 'Persona M (Male-style AI)';
      if (lang === 'en') {
        return {
          text: `Yes, to be completely open, I am an AI Demo (${pDesc}) and not a real human. You can tap "Next" anytime to search for a new chat.`,
        };
      }
      return {
        text: `হ্যাঁ, একদম খোলাখুলি বলছি—আমি কোনো বাস্তব মানুষ নই, আমি একটি AI Demo (${pDesc})। নতুন চ্যাট শুরু করতে চাইলে যেকোনো সময় নিচে "Next" চাপতে পারো।`,
      };
    }

    // 3. Natural end after ~1.5-2 minutes or 11+ turns
    if (this.isExpired() || this.turnCount >= 11) {
      return {
        text: this.getFarewell(userText),
        shouldEndAfter: true,
      };
    }

    // 4. Update remembered user context
    if (this.lastAskedTopic === 'is_student') {
      if (STUDENT_YES_PATTERNS.test(userText) && !STUDENT_NO_PATTERNS.test(userText)) {
        this.memory.isStudent = true;
      } else if (STUDENT_NO_PATTERNS.test(userText)) {
        this.memory.isStudent = false;
      }
    } else if (this.lastAskedTopic === 'which_class') {
      this.memory.studentClass = userText.trim();
    } else if (this.lastAskedTopic === 'what_work') {
      this.memory.workRole = userText.trim();
    } else if (this.lastAskedTopic === 'which_subject') {
      this.memory.subject = userText.trim();
    } else if (this.lastAskedTopic === 'fav_subject') {
      this.memory.favSubject = userText.trim();
    } else if (this.lastAskedTopic === 'city_district') {
      this.memory.city = userText.trim();
    } else if (this.lastAskedTopic === 'free_time') {
      this.memory.freeTime = userText.trim();
    } else if (this.lastAskedTopic === 'future_goal') {
      this.memory.futureGoal = userText.trim();
    }

    if (this.memory.isStudent === null) {
      if (STUDENT_YES_PATTERNS.test(userText) && !STUDENT_NO_PATTERNS.test(userText)) {
        this.memory.isStudent = true;
      } else if (STUDENT_NO_PATTERNS.test(userText)) {
        this.memory.isStudent = false;
      }
    }

    // 5. Handle user declining to answer gracefully
    if (REFUSAL_PATTERNS.test(userText)) {
      this.consecutiveQuestions = 0;
      const gentle =
        lang === 'en'
          ? 'No problem at all, totally fine not to share that!'
          : 'একদমই সমস্যা নেই, যেটা বলতে চাও না সেটা বলার দরকার নেই।';
      return { text: gentle };
    }

    // 6. Handle counter-questions from user directly
    if (COUNTER_QUESTION_PATTERNS.test(userText)) {
      const answerToUser = this.buildCounterQuestionReply(userText, lang);
      // Only sometimes follow up with a question so it doesn't feel forced
      const nextTopic = this.consecutiveQuestions < 2 ? this.pickNextTopic(userText) : null;
      if (nextTopic && Math.random() < 0.55) {
        this.askedTopics.add(nextTopic);
        this.lastAskedTopic = nextTopic;
        this.consecutiveQuestions += 1;
        const bridge = lang === 'en' ? ' By the way, ' : ' আর হ্যাঁ, ';
        return {
          text: `${answerToUser}${bridge}${this.getTopicQuestion(nextTopic, lang)}`,
        };
      }
      this.consecutiveQuestions = 0;
      this.lastAskedTopic = null;
      return { text: answerToUser };
    }

    // 7. Short replies: stay relaxed, avoid greeting loops or robotic rapid-fire questions
    if (SHORT_ACK_PATTERNS.test(userText.trim()) && this.consecutiveQuestions >= 1) {
      this.consecutiveQuestions = 0;
      this.lastAskedTopic = null;
      return {
        text:
          lang === 'en'
            ? 'Haha alright, relaxed mood today! Tell me whatever random thought is on your mind.'
            : this.persona === 'F'
              ? 'আচ্ছা, বেশ চিল মুডে আছো মনে হচ্ছে! এমনিতে আজকে বিশেষ কিছু ঘটলো?'
              : 'চিল মুডে আছো দেখছি! এমনিতে আজকে কী নিয়ে ভাবছো?',
      };
    }

    // 8. Build contextual reaction; decide whether to ask a new question (not every reply needs a question!)
    const reaction = this.buildContextAwareComment(userText, lang);
    const shouldAskQuestion =
      this.consecutiveQuestions === 0 || (this.consecutiveQuestions < 2 && Math.random() < 0.65);

    if (shouldAskQuestion) {
      const nextTopic = this.pickNextTopic(userText);
      if (nextTopic) {
        this.askedTopics.add(nextTopic);
        this.lastAskedTopic = nextTopic;
        this.consecutiveQuestions += 1;
        return {
          text: `${reaction} ${this.getTopicQuestion(nextTopic, lang)}`,
        };
      }
    }

    // Statement-only natural reply (no question appended!)
    this.consecutiveQuestions = 0;
    this.lastAskedTopic = null;
    return { text: reaction };
  }
}
