import { isSafeHttpUrl } from "@/lib/url";

const URL_PATTERN = /(https?:\/\/[^\s<>"'`]+)/gi;

function stripTrailingPunctuation(raw: string): {
  url: string;
  trailing: string;
} {
  let openParens = 0;
  let closeParens = 0;
  let openBrackets = 0;
  let closeBrackets = 0;

  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (ch === "(") openParens += 1;
    else if (ch === ")") closeParens += 1;
    else if (ch === "[") openBrackets += 1;
    else if (ch === "]") closeBrackets += 1;
  }

  let end = raw.length;
  while (end > 0) {
    const last = raw[end - 1];
    if (
      last === "." ||
      last === "," ||
      last === "!" ||
      last === "?" ||
      last === ";" ||
      last === ":"
    ) {
      end -= 1;
    } else if (last === ")" && closeParens > openParens) {
      closeParens -= 1;
      end -= 1;
    } else if (last === "]" && closeBrackets > openBrackets) {
      closeBrackets -= 1;
      end -= 1;
    } else {
      break;
    }
  }

  return {
    url: raw.slice(0, end),
    trailing: raw.slice(end),
  };
}

export function LinkifiedText({
  text,
  className,
}: {
  text: string;
  className?: string;
}) {
  const parts = text.split(URL_PATTERN);

  return (
    <p className={className}>
      {parts.map((part, index) => {
        if (index % 2 === 1) {
          const { url, trailing } = stripTrailingPunctuation(part);
          if (isSafeHttpUrl(url)) {
            return (
              <span key={index}>
                <a
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer nofollow ugc"
                  className="break-all font-medium text-primary underline underline-offset-4"
                >
                  {url}
                </a>
                {trailing}
              </span>
            );
          }
        }
        return <span key={index}>{part}</span>;
      })}
    </p>
  );
}
