export const CLOUDCRAFT_EVENT_SEED = {
  id: "cloudcraft-317773697",
  slug: "cloudcraft-aws-hands-on-workshop",
  title: "CloudCraft – AWS Hands-On Workshop",
  subtitle: "Build, Deploy & Scale on AWS – Hands-On Edition · Speaker: Krutarth Rindani",
  category: "Hands-On Workshop",
  description:
    "Step into the world of Cloud Computing with Speaker Krutarth Rindani! Explore core AWS services (EC2, S3, IAM & Lambda), launch your first EC2 instance, host websites on Amazon S3, build a serverless function with AWS Lambda, and get a Cloud Career Roadmap — plus food, refreshments, and exciting goodies.",
  tagline: "BUILD, DEPLOY & SCALE ON AWS · HANDS-ON EDITION",
  eyebrow: "AWS SBG LJIET · MEETUP #317773697",
  eventDate: "2026-12-20",
  eventTime: "10:00 AM – 12:30 PM",
  venueName: "Architecture Auditorium, LJ University",
  venueLocation: "LJ University Rd, off SG Highway, Sarkhej, Ahmedabad, GJ 382210",
  venueMapUrl:
    "https://www.google.com/maps/search/?api=1&query=LJ+University+Sarkhej+Ahmedabad+382210",
  bannerImageUrl: "/assets/aws-banner.svg",
  salesStartAt: "2026-12-01T00:00:00+05:30",
  salesEndAt: "2026-12-20T10:00:00+05:30",
  totalCapacity: 120,
  passName: "Workshop Pass",
  passDescription:
    "Full hands-on workshop entry (EC2, S3, IAM, Lambda), food & refreshments, and exciting goodies.",
  price: 99,
  hasFoodOption: true,
  foodOptions: ["Regular", "Jain"],
  extraInfo:
    "Bring a fully charged laptop and an AWS Free Tier account. Meetup: https://www.meetup.com/aws-sbg-at-lj-institute-of-engineering-and-technology/events/317773697/",
  contactEmail: "aws.sbg.ljiet@gmail.com",
  contactInstagram: "@aws_sbg_ljiet",
} as const;

export const CLOUDCRAFT_DEFAULT_SCHEDULE = [
  {
    time: "10:00 AM",
    title: "Introduction to AWS Cloud",
    desc: "What is Cloud Computing and Why AWS? Opening keynote by Speaker Krutarth Rindani.",
    track: "CloudCraft Workshop",
    awsService: "AWS Cloud Foundations",
    level: "Beginner Friendly",
  },
  {
    time: "10:25 AM",
    title: "AWS Core Services Deep Dive",
    desc: "Exploring Amazon EC2, Amazon S3, AWS IAM & AWS Lambda architecture essentials.",
    track: "Core Services",
    awsService: "EC2 · S3 · IAM · Lambda",
    level: "Level 100",
  },
  {
    time: "10:50 AM",
    title: "Hands-On Lab: Launch EC2 & Host a Website",
    desc: "Launch your first EC2 instance, configure security groups, and host a live web app.",
    track: "Hands-On Lab",
    awsService: "Amazon EC2",
    level: "Hands-On",
  },
  {
    time: "11:20 AM",
    title: "Hands-On Lab: Static Hosting with Amazon S3",
    desc: "Store assets and host static websites securely using Amazon S3.",
    track: "Hands-On Lab",
    awsService: "Amazon S3",
    level: "Hands-On",
  },
  {
    time: "11:45 AM",
    title: "Hands-On Lab: Serverless Function with AWS Lambda",
    desc: "Build and test an event-driven serverless function using AWS Lambda.",
    track: "Serverless Lab",
    awsService: "AWS Lambda",
    level: "Hands-On",
  },
  {
    time: "12:10 PM",
    title: "Live Q&A, Cloud Career Roadmap, Food & Goodies",
    desc: "Career roadmap in Cloud Computing, interactive Q&A, refreshments & exciting goodies.",
    track: "Q&A & Networking",
    awsService: "AWS Career Roadmap",
    level: "All Levels",
  },
];

export const CLOUDCRAFT_DEFAULT_FAQS = [
  {
    q: "What should I bring to CloudCraft – AWS Hands-On Workshop?",
    a: "Please bring a fully charged laptop and an active AWS Free Tier account so you can build along during the EC2, S3, and Lambda labs.",
  },
  {
    q: "Who is the speaker and where is the venue?",
    a: "The workshop is led by Krutarth Rindani at Architecture Auditorium, LJ University (LJ University Rd, off SG Highway, Sarkhej, Ahmedabad) from 10:00 AM to 12:30 PM on 20 December 2026.",
  },
  {
    q: "Are food and goodies included with the pass?",
    a: "Yes! Food & refreshments and exciting AWS Student Builder Group goodies are provided at the venue. Your QR pass tracks Entry, Food, and Goodies at the desk.",
  },
  {
    q: "How do I receive my QR pass?",
    a: "Once your registration is confirmed by the organizer admin, your unique QR ticket and PDF pass are automatically generated and emailed to your registered email address.",
  },
  {
    q: "Can I register for multiple AWS events?",
    a: "Yes! Each event issues its own dedicated digital QR pass and PDF ticket.",
  },
];

export const CLOUDCRAFT_DEFAULT_INCLUSIONS = [
  { title: "AWS Core Services", subtitle: "EC2, S3, IAM & Lambda", icon: "Cloud" },
  { title: "Hands-On Building", subtitle: "Host apps & serverless", icon: "Terminal" },
  { title: "Food & Refreshments", subtitle: "Included at venue", icon: "Utensils" },
  { title: "Exciting Goodies", subtitle: "AWS SBG swag kit", icon: "Cpu" },
];
