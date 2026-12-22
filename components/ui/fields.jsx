import { cn } from '@/lib/utils';

const fieldClass = 'border-input bg-background text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring w-full min-w-0 rounded-md border px-3 py-2 text-base transition-colors disabled:cursor-not-allowed disabled:opacity-55 aria-invalid:border-red-700';

export function Input({ className, type, ...props }) {
  const check = type === 'checkbox' || type === 'radio';
  return <input type={type} data-slot="input" className={cn(check ? 'size-4 accent-primary' : fieldClass,className)} {...props} />;
}

export function Textarea({ className, ...props }) {
  return <textarea data-slot="textarea" className={cn(fieldClass,'min-h-20 resize-y',className)} {...props} />;
}

export function NativeSelect({ className, ...props }) {
  return <select data-slot="native-select" className={cn(fieldClass,'min-h-11',className)} {...props} />;
}
