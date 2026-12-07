/** Decorative Santa for the home hero. */
export default function SantaMark({ className = '' }) {
  return (
    <div className={`santa-mark ${className}`.trim()} aria-hidden="true">
      <img className="santa-mark-img" src={`${import.meta.env.BASE_URL}santa1.jpg`} alt="" />
    </div>
  )
}
