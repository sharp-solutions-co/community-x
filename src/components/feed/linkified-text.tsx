import { isSafeHttpUrl } from "@/lib/url";

const URL_PATTERN = /(https?:\/\/[^\s<>"'`]+)/gi;

function stripTrailingPunctuation(raw: string): {
  url: string;
  trailing: string;
} {
  let url = raw;
  let trailing = "";
  while (url.length > 0 && /[.,!?;:)\]]$/.test(url)) {
    trailing = url.slice(-1) + trailing;
    url = url.slice(0, -1);
  }
  return { url, trailing };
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
