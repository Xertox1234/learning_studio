import{un as e}from"./main-Dzw34Uzl.js";var t=e();function n({type:e=`text`,label:n,name:r,value:i,onChange:a,error:o,required:s=!1,placeholder:c,disabled:l=!1,className:u=``,...d}){let f=r||n?.toLowerCase().replace(/\s+/g,`-`),p=o?`border-error focus:border-error focus:ring-error`:`border-line-2 focus:border-primary focus:ring-primary`;return(0,t.jsxs)(`div`,{className:`w-full ${u}`,children:[n&&(0,t.jsxs)(`label`,{htmlFor:f,className:`block text-sm font-medium text-ink-2 mb-1`,children:[n,s&&(0,t.jsx)(`span`,{className:`text-error ml-1`,"aria-label":`required`,children:`*`})]}),(0,t.jsx)(`input`,{type:e,id:f,name:r,value:i,onChange:a,placeholder:c,disabled:l,required:s,"aria-invalid":!!o,"aria-describedby":o?`${f}-error`:void 0,className:`
          block w-full px-3 py-2
          border rounded-lg
          text-ink placeholder-ink-3
          focus:outline-none focus:ring-2 focus:ring-offset-0
          disabled:bg-surface-2 disabled:text-ink-3 disabled:cursor-not-allowed
          transition-colors
          ${p}
        `,...d}),(0,t.jsx)(`p`,{id:`${f}-error`,"aria-live":`polite`,"aria-atomic":`true`,className:o?`mt-1 text-sm text-error`:`sr-only`,children:o})]})}export{n as t};