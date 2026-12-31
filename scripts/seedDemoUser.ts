import { ensureDemoUser } from "../lib/demo";
import { DEMO_EMAIL } from "../lib/demoAccount";

// Fills the same demo account that the "Try Demo" button uses.
ensureDemoUser(6)
  .then(({ expenses }) => {
    console.log(`✅ ${DEMO_EMAIL} is ready with ${expenses} expenses`);
    process.exit();
  })
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
