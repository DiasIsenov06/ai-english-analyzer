import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyPassword, createToken } from "@/lib/auth";

export async function POST(request: Request) {
  try {
    const { email, password } = await request.json();

    if (typeof email !== "string" || typeof password !== "string" || !email || !password || email.length > 254 || password.length > 256) {
      return NextResponse.json(
        { error: "Email и пароль обязательны" },
        { status: 400 }
      );
    }

    const user = await prisma.user.findUnique({ where: { email }, include: { communityProfile: { select: { displayName: true } } } });

    if (!user) {
      return NextResponse.json(
        { error: "Неверный email или пароль" },
        { status: 401 }
      );
    }

    const valid = await verifyPassword(password, user.password);

    if (!valid) {
      return NextResponse.json(
        { error: "Неверный email или пароль" },
        { status: 401 }
      );
    }

    if (user.isSuspended) return NextResponse.json({ error: "Аккаунтыңызға уақытша шектеу қойылған. Әкімшіге хабарласыңыз." }, { status: 403 });

    const token = await createToken({ userId: user.id, email: user.email });

    return NextResponse.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        level: user.level,
        goal: user.goal,
        hasCompletedOnboarding: user.hasCompletedOnboarding,
        role: user.role === 'admin' ? 'admin' : 'user',
        displayName: user.communityProfile?.displayName,
      },
    });
  } catch (e) {
    console.error("Login error:", e);

    return NextResponse.json(
      { error: "Ошибка входа" },
      { status: 500 }
    );
  }
}
