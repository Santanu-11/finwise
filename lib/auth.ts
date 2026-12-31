import type { NextAuthOptions } from "next-auth";
import GoogleProvider, { type GoogleProfile } from "next-auth/providers/google";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcrypt";
import { clearAttempts, clientIp, takeAttempt } from "./rateLimit";
import { findUserByEmail, userForGoogleLogin } from "./users";

export const authOptions: NextAuthOptions = {
  session: { strategy: "jwt" },
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
    }),
    Credentials({
      name: "Credentials",
      credentials: { email: {}, password: {} },
      async authorize(credentials, req) {
        const { email, password } = credentials ?? {};
        // Only plain text is accepted, so nobody can send a database query as the email.
        if (typeof email !== "string" || typeof password !== "string") return null;

        const ip = clientIp(req.headers?.["x-forwarded-for"]);
        const who = `${email.trim().toLowerCase().slice(0, 200)}|${ip}`;
        const allowed = (await takeAttempt("loginPerIp", ip)) && (await takeAttempt("loginPerEmail", who));
        if (!allowed) throw new Error("TooManyAttempts");

        const user = await findUserByEmail(email);
        if (!user?.password || !(await bcrypt.compare(password, user.password))) return null;

        await clearAttempts("loginPerEmail", who);
        if (user.mustVerifyEmail) throw new Error("EmailNotVerified");
        return {
          id: user.id,
          email: user.email,
          name: user.name,
          sessionVersion: user.sessionVersion,
        };
      },
    }),
  ],
  callbacks: {
    async signIn({ account, profile }) {
      if (account?.provider !== "google") return true;
      const google = profile as GoogleProfile | undefined;
      return Boolean(google?.email && google.email_verified);
    },
    async jwt({ token, account, profile, user }) {
      if (account?.provider === "google" && profile?.email) {
        const owner = await userForGoogleLogin(profile.email, profile.name);
        token.userId = owner.id;
        token.sessionVersion = owner.sessionVersion;
      } else if (user) {
        token.userId = user.id;
        token.sessionVersion = user.sessionVersion ?? 0;
      }
      return token;
    },
    async session({ session, token }) {
      session.userId = token.userId;
      session.sessionVersion = token.sessionVersion ?? 0;
      return session;
    },
  },
  pages: { signIn: "/signin", error: "/signin" },
};
