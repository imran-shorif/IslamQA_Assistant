/**
 * Generates the Google Apps Script that builds the user survey form (pipeline/eval/user-survey-form.md).
 * The app is not hosted publicly, so the form shows the full pipeline's answers from the expert set.
 * The 50 questions make 10 sets of 5 (five different categories each); the last digit of the
 * respondent's phone number picks the set, so 30 respondents give about 3 ratings per question.
 * Input:  pipeline/data/index/expert-set.json (npx tsx pipeline/eval-expert-set.ts)
 * Output: pipeline/data/index/survey-form.script.json (Apps Script project; run buildForm once)
 */
import { readFile, writeFile } from "node:fs/promises";

const dir = new URL("./data/index/", import.meta.url);
const rows = JSON.parse(await readFile(new URL("expert-set.json", dir), "utf8"));
const taxonomy = JSON.parse(await readFile(new URL("./eval/taxonomy.json", import.meta.url), "utf8"));
const byId = new Map(rows.map((r) => [r.id, r]));

/** Google Forms limits description length, so long answers are split at line breaks. */
function chunks(text, max = 2500) {
  const out = [""];
  for (const line of text.split("\n")) {
    if (out.at(-1).length + line.length + 1 > max && out.at(-1)) out.push("");
    out[out.length - 1] += (out.at(-1) ? "\n" : "") + line;
  }
  return out;
}

const sets = Array.from({ length: 10 }, (_, k) =>
  [0, 2, 4, 6, 8].map((o) => {
    const r = byId.get(`${taxonomy.categories[(k % 2) + o].id}-${Math.floor(k / 2) + 1}`);
    return { id: r.id, q: r.question, a: chunks(r.full) };
  })
);
if (new Set(sets.flat().map((x) => x.id)).size !== 50) throw new Error("sets do not cover the 50 questions");

const code = `const SETS = ${JSON.stringify(sets)};

function buildForm() {
  const LIKERT = ['১ একদম একমত নই', '২ একমত নই', '৩ নিরপেক্ষ', '৪ একমত', '৫ পুরোপুরি একমত'];
  const NAV = FormApp.PageNavigationType;
  const form = FormApp.create('Search Fatwa: ফতোয়া অনুসন্ধান সহায়কের মূল্যায়ন');
  form.setDescription('আসসালামু আলাইকুম। এটি একটি স্নাতক থিসিসের জরিপ। Search Fatwa বিশ্বস্ত ফতোয়ার ওয়েবসাইট থেকে তথ্য খুঁজে বাংলায় উত্তর দেয়, সাথে মূল ফতোয়ার লিংক দেয়। আপনি ৫টি প্রশ্নের উত্তর পড়বেন এবং মতামত দেবেন। সময় লাগবে প্রায় ২০ মিনিট।\\n\\n• অংশ নিতে বয়স কমপক্ষে ১৮ হতে হবে।\\n• নাম, ফোন নম্বর বা ইমেইল নেওয়া হবে না।\\n• উত্তরগুলো শুধু গবেষণার কাজে, সম্মিলিতভাবে ব্যবহার করা হবে।\\n• জমা দেওয়ার আগে যেকোনো সময় ছেড়ে যেতে পারেন।\\n• এখানে দেখানো উত্তর কোনো মুফতির ফতোয়ার বিকল্প নয়।')
    .setProgressBar(false).setCollectEmail(false).setAllowResponseEdits(false)
    .setConfirmationMessage('জাযাকাল্লাহু খাইরান। আপনার মতামত জমা হয়েছে।');
  const consent = form.addMultipleChoiceItem().setTitle('আমার বয়স ১৮ বা বেশি। আমি উপরের তথ্য পড়েছি এবং স্বেচ্ছায় অংশ নিতে সম্মত।').setRequired(true);

  const about = form.addPageBreakItem().setTitle('আপনার সম্পর্কে');
  consent.setChoices([consent.createChoice('হ্যাঁ', about), consent.createChoice('না', NAV.SUBMIT)]);
  const mc = (t, c) => form.addMultipleChoiceItem().setTitle(t).setChoiceValues(c).setRequired(true);
  mc('বয়স', ['১৮–২৪', '২৫–৩৪', '৩৫–৪৪', '৪৫ বা বেশি']);
  mc('আপনি কোন মাযহাব অনুসরণ করেন?', ['হানাফি', 'শাফেয়ি', 'মালিকি', 'হাম্বলি', 'সালাফি (নির্দিষ্ট মাযহাব নয়)', 'নিশ্চিত নই']);
  mc('অনলাইনে ধর্মীয় মাসআলা কতবার খোঁজেন?', ['কখনো না', 'কালেভদ্রে', 'মাসে একবার', 'সপ্তাহে একবার', 'প্রতিদিন']);
  form.addCheckboxItem().setTitle('সাধারণত কোথায় খোঁজেন? (একাধিক বাছতে পারেন)').setChoiceValues(['ইমাম বা আলেমকে জিজ্ঞেস করি', 'ফতোয়ার ওয়েবসাইট', 'YouTube', 'Facebook গ্রুপ', 'ChatGPT বা অন্য AI', 'বই']).setRequired(true);
  const digit = form.addListItem().setTitle('আপনার ফোন নম্বরের শেষ অঙ্কটি কত?').setHelpText('কোন ৫টি প্রশ্ন দেখবেন, শুধু তা ঠিক করতে লাগে। পুরো নম্বর লিখবেন না।').setRequired(true);

  const starts = [];
  SETS.forEach((set, k) => set.forEach((x, i) => {
    const page = form.addPageBreakItem().setTitle('প্রশ্ন ' + '১২৩৪৫'[i] + '/৫: ' + x.q)
      .setHelpText('উত্তরটি পড়ুন এবং নিচের উৎসের অন্তত একটি লিংক খুলে দেখুন। তারপর মতামত দিন।');
    if (i === 0) starts.push(page);
    x.a.forEach((t, j) => form.addSectionHeaderItem().setTitle(j ? 'উত্তর (বাকি অংশ)' : 'Search Fatwa-র উত্তর').setHelpText(t));
    form.addGridItem().setTitle('[' + x.id + '] কথাগুলোর সাথে আপনি কতটা একমত?').setRows([
      'উত্তরটি প্রশ্নের জবাব দিয়েছে।',
      'উত্তরটি পরিষ্কার এবং সহজে বোঝা যায়।',
      'উত্তরের বাংলা ভাষা শুদ্ধ ও স্বাভাবিক।',
      'লিংক খুললে সেই ফতোয়াই পাওয়া যায়, যার উপর উত্তরটি দাঁড়িয়ে আছে।',
      'উৎস যাচাই করা যায় বলে আমি এই উত্তরে আস্থা রাখি।',
      'উত্তরে আমার মাযহাবের মত পাওয়া গেছে।',
      'অন্য কাউকে জিজ্ঞেস না করেই আমি এই উত্তর অনুযায়ী আমল করব।'
    ]).setColumns(LIKERT).setRequired(true);
    form.addParagraphTextItem().setTitle('[' + x.id + '] উত্তরে কী ভুল বা কী বাদ পড়েছে মনে হয়েছে? (ঐচ্ছিক)');
  }));

  const overall = form.addPageBreakItem().setTitle('সামগ্রিক মতামত');
  // A page break's "go to" applies to the page before it: each set ends by jumping to the overall page.
  starts.slice(1).forEach((p) => p.setGoToPage(overall));
  digit.setChoices(starts.map((p, k) => digit.createChoice(String(k), p)));
  mc('নিজে ফতোয়ার ওয়েবসাইটে খোঁজার তুলনায় এই ধরনের উত্তর কেমন?', ['অনেক খারাপ', 'খারাপ', 'একই রকম', 'ভালো', 'অনেক ভালো']);
  form.addParagraphTextItem().setTitle('আরও ভালো করতে আপনার পরামর্শ (ঐচ্ছিক)');
  const used = form.addMultipleChoiceItem().setTitle('আপনি কি Search Fatwa অ্যাপটি নিজে চালিয়ে দেখেছেন?').setRequired(true);
  const sus = form.addPageBreakItem().setTitle('অ্যাপ ব্যবহারের অভিজ্ঞতা');
  used.setChoices([used.createChoice('হ্যাঁ', sus), used.createChoice('না', NAV.SUBMIT)]);
  form.addGridItem().setTitle('কথাগুলোর সাথে আপনি কতটা একমত?').setRows([
    'আমি এই সিস্টেমটি নিয়মিত ব্যবহার করতে চাইব।',
    'সিস্টেমটি অপ্রয়োজনে জটিল মনে হয়েছে।',
    'সিস্টেমটি ব্যবহার করা সহজ মনে হয়েছে।',
    'এটি ব্যবহার করতে আমার কারিগরি জ্ঞানসম্পন্ন কারও সাহায্য লাগবে।',
    'সিস্টেমের বিভিন্ন অংশ সুন্দরভাবে একসাথে কাজ করে।',
    'সিস্টেমে অনেক অসংগতি আছে বলে মনে হয়েছে।',
    'বেশির ভাগ মানুষ খুব দ্রুত এটি ব্যবহার করা শিখে যাবে।',
    'সিস্টেমটি ব্যবহার করা খুব ঝামেলার মনে হয়েছে।',
    'সিস্টেমটি ব্যবহারে আমি আত্মবিশ্বাসী ছিলাম।',
    'ব্যবহার শুরু করার আগে আমাকে অনেক কিছু শিখতে হয়েছে।'
  ]).setColumns(LIKERT).setRequired(true);
  if (form.setPublished) form.setPublished(true);
  console.log('EDIT ' + form.getEditUrl());
  console.log('SHARE ' + form.getPublishedUrl());
}
`;
const manifest = { timeZone: "Asia/Dhaka", exceptionLogging: "STACKDRIVER", runtimeVersion: "V8", oauthScopes: ["https://www.googleapis.com/auth/forms"] };
await writeFile(
  new URL("survey-form.script.json", dir),
  JSON.stringify({ files: [{ name: "Code", type: "server_js", source: code }, { name: "appsscript", type: "json", source: JSON.stringify(manifest, null, 2) }] })
);
new Function(code); // syntax check
console.log(`ok: ${sets.flat().length} questions, longest answer in ${Math.max(...sets.flat().map((x) => x.a.length))} parts, ${code.length} chars`);
