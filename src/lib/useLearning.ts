'use client';
import {useCallback,useEffect,useState} from 'react';
import {useAuth} from '@/context/AuthContext';
import {authFetch} from './authFetch';
import type {LearningProgress} from './learning-types';
export function useLearning(){
 const {user,isLoading}=useAuth();const [progress,setProgress]=useState<LearningProgress|null>(null);const [loading,setLoading]=useState(true);const [error,setError]=useState('');
 const reload=useCallback(async()=>{if(!user){setProgress(null);setLoading(false);return}setLoading(true);setError('');try{const response=await authFetch('/api/learning/progress');if(!response.ok)throw new Error(response.status===401?'Сеанс аяқталды. Аккаунтыңызға қайта кіріңіз.':'Прогресті жүктеу мүмкін болмады.');setProgress(await response.json())}catch(e){setError(e instanceof Error?e.message:'Байланысты тексеріп, қайталаңыз.')}finally{setLoading(false)}},[user]);
 useEffect(()=>{if(!isLoading)void reload()},[reload,isLoading]);return{progress,loading:loading||isLoading,error,reload,setProgress};
}
