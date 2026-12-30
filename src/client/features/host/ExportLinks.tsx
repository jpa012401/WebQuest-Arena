type Props = { href: (format: 'json' | 'csv') => string };

export const ExportLinks = ({ href }: Props) =>
  (['json', 'csv'] as const).map((format) => (
    <a
      key={format}
      href={href(format)}
      download
      className="retro-btn rounded border-blue-400 bg-blue-600 px-4 py-2 text-lg text-white hover:bg-blue-500"
    >
      {`Export ${format.toUpperCase()}`}
    </a>
  ));
