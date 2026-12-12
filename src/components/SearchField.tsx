import { useRef, type RefObject } from 'react';
import { Search, X } from 'lucide-react';

type Props = {
  className: string;
  label: string;
  placeholder: string;
  value: string;
  onChange: (value:string) => void;
  clearLabel?: string;
  inputRef?: RefObject<HTMLInputElement|null>;
  id?: string;
  onEscape?: () => void;
};

export function SearchField({className,label,placeholder,value,onChange,inputRef,id,onEscape,clearLabel='Clear search'}:Props) {
  const local = useRef<HTMLInputElement>(null);
  const input = inputRef ?? local;
  return <div id={id} className={`search-field ${className}`}>
    <Search size={17} aria-hidden="true"/>
    <input type="search" ref={input} aria-label={label} autoComplete="off" placeholder={placeholder}
      value={value} onChange={event=>onChange(event.target.value)}
      onKeyDown={event=>{
        if(event.key==='Escape' && (onEscape || value)) {
          event.preventDefault();
          if(onEscape) onEscape(); else onChange('');
        }
      }}/>
    {value && <button type="button" aria-label={clearLabel} onClick={()=>{onChange('');input.current?.focus();}}>
      <X size={16} aria-hidden="true"/>
    </button>}
  </div>;
}
