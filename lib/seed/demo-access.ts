import { demoHouseholdKey, demoOwnerEmail } from "./run-demo-loader";

interface MembershipLike {
  household: { demo_key: string | null; is_demo: boolean };
  me: { role: "owner" | "member" };
}

/**
 * Who may see the demo buttons:
 *  - Reset: an owner of the household flagged as the demo household.
 *  - Load (first time): the account whose email is the seed's owner (Alex) while
 *    they are not yet in the demo household.
 */
export function demoAccess(email: string, memberships: MembershipLike[]) {
  const key = demoHouseholdKey();
  const demo = memberships.find((m) => m.household.is_demo && m.household.demo_key === key);
  const canReset = demo?.me.role === "owner";
  const canLoad = !demo && email.toLowerCase() === demoOwnerEmail();
  return { canLoad, canReset, inDemoHousehold: !!demo };
}
