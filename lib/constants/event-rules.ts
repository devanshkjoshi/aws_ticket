export interface EventRule {
  id: number;
  text: string;
  isCritical?: boolean;
  segments: {
    text: string;
    bold: boolean;
  }[];
  category?: "admission" | "security" | "conduct" | "liability" | "media" | "disclaimer";
}

export const EVENT_RULES_AGREEMENT_TEXT =
  "I confirm that I have read and agree to the Terms & Conditions and AWS Event Guidelines.";

export const AWS_SBG_EVENT_RULES: EventRule[] = [
  {
    id: 1,
    text: "AWS Community Day is an independent community-led AWS technical conference organized for cloud builders, developers, and students.",
    category: "disclaimer",
    isCritical: true,
    segments: [
      { text: "AWS Community Day is an ", bold: false },
      { text: "independent community-led AWS technical event,", bold: true },
      { text: " curated for cloud builders, developers, and students.", bold: false },
    ],
  },
  {
    id: 2,
    text: "One pass admits one attendee for single check-in only. The QR code on your pass is valid for one entry scan.",
    category: "admission",
    segments: [
      { text: "One pass admits ", bold: false },
      { text: "one attendee,", bold: true },
      { text: " for ", bold: false },
      { text: "single check-in only.", bold: true },
      { text: " The QR code on your pass is valid for one scan.", bold: false },
    ],
  },
  {
    id: 3,
    text: "Do not share or forward your QR pass. Only the first valid scan will be admitted at the registration desk.",
    category: "admission",
    segments: [
      { text: "Do not share or forward your QR pass. ", bold: false },
      { text: "Only the first valid scan will be admitted.", bold: true },
    ],
  },
  {
    id: 4,
    text: "Passes are non-refundable and non-transferable once confirmed.",
    category: "admission",
    isCritical: true,
    segments: [
      { text: "Passes are ", bold: false },
      { text: "non-refundable and non-transferable.", bold: true },
      { text: " No refund for non-attendance or late arrival.", bold: false },
    ],
  },
  {
    id: 5,
    text: "Carry a valid Government or College Photo ID along with your digital QR pass for verification at the venue.",
    category: "admission",
    segments: [
      { text: "Carry a ", bold: false },
      { text: "valid Photo ID", bold: true },
      { text: " along with your digital QR pass for gate verification.", bold: false },
    ],
  },
  {
    id: 6,
    text: "Bring your laptop fully charged for hands-on AWS Lambda, Amazon Bedrock, and AWS GameDay workshop sessions.",
    category: "conduct",
    segments: [
      { text: "Bring a ", bold: false },
      { text: "charged laptop", bold: true },
      { text: " if participating in hands-on AWS workshops and AWS GameDay.", bold: false },
    ],
  },
  {
    id: 7,
    text: "All attendees and bags are subject to standard venue security screening at entry.",
    category: "security",
    segments: [
      { text: "All attendees and bags are subject to ", bold: false },
      { text: "security screening", bold: true },
      { text: " at entry.", bold: false },
    ],
  },
  {
    id: 8,
    text: "Smoking, vapes, alcohol, and prohibited items are strictly not permitted inside the conference venue.",
    category: "security",
    isCritical: true,
    segments: [
      { text: "Smoking, vapes, alcohol, and prohibited items are strictly ", bold: false },
      { text: "not permitted", bold: true },
      { text: " inside the conference venue.", bold: false },
    ],
  },
  {
    id: 9,
    text: "Follow the AWS Community Code of Conduct: maintain respectful, inclusive, and harassment-free collaboration across all tracks.",
    category: "conduct",
    segments: [
      { text: "Follow the ", bold: false },
      { text: "AWS Community Code of Conduct:", bold: true },
      { text: " keep all sessions respectful, inclusive, and welcoming.", bold: false },
    ],
  },
  {
    id: 10,
    text: "Session schedules, speakers, and track capacities are subject to change based on auditorium seating availability.",
    category: "liability",
    segments: [
      { text: "Session schedules and track capacities are ", bold: false },
      { text: "subject to change", bold: true },
      { text: " based on room seating.", bold: false },
    ],
  },
  {
    id: 11,
    text: "Event photography and session recordings may be captured for official AWS community recaps.",
    category: "media",
    segments: [
      { text: "Event photography and session recordings may be used for ", bold: false },
      { text: "official AWS community recaps.", bold: true },
    ],
  },
];
