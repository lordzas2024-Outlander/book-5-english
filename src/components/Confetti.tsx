const colors = ['#22C55E', '#0EA5E9', '#F59E0B', '#EC4899', '#8B5CF6', '#14B8A6']

// Lightweight CSS confetti burst for celebrations (perfect score).
export default function Confetti({ pieces = 40 }: { pieces?: number }) {
  return (
    <div className="lab-confetti" aria-hidden="true" data-testid="confetti">
      {Array.from({ length: pieces }, (_, i) => (
        <span
          key={i}
          style={{
            left: `${(i * 97) % 100}%`,
            background: colors[i % colors.length],
            animationDelay: `${(i % 10) * 0.12}s`,
            width: `${8 + (i % 3) * 3}px`,
          }}
        />
      ))}
    </div>
  )
}
