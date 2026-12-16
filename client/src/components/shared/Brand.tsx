export function Brand({ small = false }: { small?: boolean }) {
  return (
    <div className={`brand ${small ? 'small' : ''}`}>
      <span className="brand-mark" />
      <span>
        offscript<span className="brand-dot">.</span>
      </span>
    </div>
  );
}
