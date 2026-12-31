/** What the admin page shows. */
export type AdminView = {
  /** Without the demo account. */
  people: {
    accounts: number;
    /** Added at least one expense. */
    started: number;
    /** Added expenses in at least two different weeks. */
    cameBack: number;
    /** Did something in the last 7 days. */
    active: number;
  };
  answers: { helpful: number; unhelpful: number };
  feedback: {
    id: string;
    kind: "answer" | "problem" | "idea" | "other";
    helpful: boolean | null;
    reason: "wrong" | "unanswered" | "unclear" | "other" | null;
    message: string;
    question: string | null;
    answer: string | null;
    model: string | null;
    tools: string[] | null;
    done: boolean;
    createdAt: string;
  }[];
  errors: { key: string; place: string; message: string; count: number; firstSeen: string; lastSeen: string }[];
};
