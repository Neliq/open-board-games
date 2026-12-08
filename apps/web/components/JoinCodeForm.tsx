'use client';

import { useId, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@obg/ui/components/button';
import { Input } from '@obg/ui/components/input';
import { Label } from '@obg/ui/components/label';
import { strings } from '../lib/strings.en';

/** Room code box: goes to `/play/online/<CODE>`, where the player picks a name. */
export function JoinCodeForm() {
  const id = useId();
  const router = useRouter();
  const [code, setCode] = useState('');
  const clean = code.trim().toUpperCase();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (clean) router.push(`/play/online/${encodeURIComponent(clean)}`);
  };

  return (
    <form onSubmit={submit} className="flex max-w-sm items-end gap-3">
      <div className="flex flex-1 flex-col gap-2">
        <Label htmlFor={`${id}-code`}>{strings.online.joinHeading}</Label>
        <Input
          id={`${id}-code`}
          value={code}
          maxLength={5}
          autoComplete="off"
          placeholder={strings.online.code}
          className="font-mono uppercase tracking-widest"
          onChange={(e) => setCode(e.target.value)}
        />
      </div>
      <Button type="submit" disabled={clean === ''}>
        {strings.online.join}
      </Button>
    </form>
  );
}
