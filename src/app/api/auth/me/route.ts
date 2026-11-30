import {NextResponse} from 'next/server';
import {authenticate} from '@/lib/requestAuth';
import {prisma} from '@/lib/prisma';
export async function GET(request:Request){const auth=await authenticate(request);if(auth.response)return auth.response;try{const user=await prisma.user.findUnique({where:{id:auth.userId},select:{id:true,email:true,level:true,goal:true,hasCompletedOnboarding:true}});if(!user)return NextResponse.json({error:'Аккаунт табылмады.'},{status:401});return NextResponse.json({user},{headers:{'Cache-Control':'private, no-store'}})}catch{return NextResponse.json({error:'Аккаунт деректері жүктелмеді.'},{status:503})}}
