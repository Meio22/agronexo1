
import type { Config } from "tailwindcss";
import cores from "tailwindcss/colors";
import plugin from "tailwindcss/plugin";

// Tema escuro: as cores prontas do Tailwind trocam de ponta (100 vira 900, 800 vira 200...), sem mexer em cada tela.
const NOMES = ["gray", "slate", "zinc", "red", "orange", "amber", "yellow", "lime", "green", "emerald", "teal", "cyan", "sky", "blue", "indigo", "violet", "purple", "pink", "rose"] as const;
const TONS = ["50", "100", "200", "300", "400", "500", "600", "700", "800", "900", "950"] as const;
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(" ");
const cor = (nome: (typeof NOMES)[number], tom: (typeof TONS)[number]) => rgb((cores[nome] as Record<string, string>)[tom]);
const porTom = (f: (nome: (typeof NOMES)[number], tom: (typeof TONS)[number]) => string, tons: readonly (typeof TONS)[number][] = TONS) =>
	Object.fromEntries(NOMES.map((n) => [n, Object.fromEntries(tons.map((t) => [t, f(n, t)]))]));
// Os tons médios clareiam no escuro para o texto continuar legível
const ESCURO = ["950", "900", "800", "700", "400", "400", "400", "300", "200", "100", "50"] as const;
const variaveis = (escuro: boolean) => Object.fromEntries(NOMES.flatMap((n) => TONS.map((t, i) => [`--${n}-${t}`, cor(n, escuro ? ESCURO[i] : t)])));

export default {
	darkMode: ["class"],
	content: [
		"./pages/**/*.{ts,tsx}",
		"./components/**/*.{ts,tsx}",
		"./app/**/*.{ts,tsx}",
		"./src/**/*.{ts,tsx}",
	],
	prefix: "",
	theme: {
		container: {
			center: true,
			padding: '2rem',
			screens: {
				'2xl': '1400px'
			}
		},
		extend: {
      fontFamily: { sans: ["Urbanist", "Arial", "sans-serif"], brand: ["Sora", "sans-serif"] },
			// Fundo forte com texto branco (botões e selos) fica igual nos dois temas
			backgroundColor: porTom((n, t) => `rgb(${cor(n, t)} / <alpha-value>)`, ["500", "600", "700"]),
			colors: {
        ...porTom((n, t) => `rgb(var(--${n}-${t}) / <alpha-value>)`),
        chart: { DEFAULT: "hsl(var(--chart) / <alpha-value>)", foreground: "hsl(var(--chart-foreground))" },
        cta: { DEFAULT: "hsl(var(--cta))", foreground: "hsl(var(--cta-foreground))" },
        band: { DEFAULT: "hsl(var(--band))", 2: "hsl(var(--band-2))", foreground: "hsl(var(--band-foreground))", muted: "hsl(var(--band-muted))" },
        success: { DEFAULT: "hsl(var(--success))", soft: "hsl(var(--success-soft))" },
        warning: { DEFAULT: "hsl(var(--warning))", soft: "hsl(var(--warning-soft))" },
        danger: { DEFAULT: "hsl(var(--danger))", soft: "hsl(var(--danger-soft))" },
        info: { soft: "hsl(var(--info-soft))" },
        neutral: { soft: "hsl(var(--neutral-soft))" },
        violeta: "hsl(var(--violeta))", limao: "hsl(var(--limao))", ocre: "hsl(var(--ocre))",
				border: 'hsl(var(--border))',
				input: 'hsl(var(--input))',
				ring: 'hsl(var(--ring))',
				background: 'hsl(var(--background))',
				foreground: 'hsl(var(--foreground))',
				primary: {
					DEFAULT: 'hsl(var(--primary))',
					foreground: 'hsl(var(--primary-foreground))'
				},
				secondary: {
					DEFAULT: 'hsl(var(--secondary))',
					foreground: 'hsl(var(--secondary-foreground))'
				},
				destructive: {
					DEFAULT: 'hsl(var(--destructive))',
					foreground: 'hsl(var(--destructive-foreground))'
				},
				muted: {
					DEFAULT: 'hsl(var(--muted))',
					foreground: 'hsl(var(--muted-foreground))'
				},
				accent: {
					DEFAULT: 'hsl(var(--accent))',
					foreground: 'hsl(var(--accent-foreground))'
				},
				popover: {
					DEFAULT: 'hsl(var(--popover))',
					foreground: 'hsl(var(--popover-foreground))'
				},
				card: {
					DEFAULT: 'hsl(var(--card))',
					foreground: 'hsl(var(--card-foreground))'
				},
				sidebar: {
					DEFAULT: 'hsl(var(--sidebar-background))',
					foreground: 'hsl(var(--sidebar-foreground))',
					primary: 'hsl(var(--sidebar-primary))',
					'primary-foreground': 'hsl(var(--sidebar-primary-foreground))',
					accent: 'hsl(var(--sidebar-accent))',
					'accent-foreground': 'hsl(var(--sidebar-accent-foreground))',
					border: 'hsl(var(--sidebar-border))',
					ring: 'hsl(var(--sidebar-ring))'
				},
				gradient: {
					from: 'hsl(var(--gradient-from))',
					to: 'hsl(var(--gradient-to))'
				}
			},
			borderRadius: {
				lg: 'var(--radius)',
				md: 'calc(var(--radius) - 2px)',
				sm: 'calc(var(--radius) - 4px)'
			},
			keyframes: {
				'accordion-down': {
					from: {
						height: '0'
					},
					to: {
						height: 'var(--radix-accordion-content-height)'
					}
				},
				'accordion-up': {
					from: {
						height: 'var(--radix-accordion-content-height)'
					},
					to: {
						height: '0'
					}
				}
			},
			animation: {
				'accordion-down': 'accordion-down 0.2s ease-out',
				'accordion-up': 'accordion-up 0.2s ease-out'
			},
			backgroundImage: {
				'gradient-primary': 'linear-gradient(135deg, hsl(var(--gradient-from)), hsl(var(--gradient-to)))',
				'gradient-primary-soft': 'linear-gradient(135deg, hsl(var(--gradient-from) / 0.1), hsl(var(--gradient-to) / 0.1))'
			}
		}
	},
	plugins: [require("tailwindcss-animate"), plugin(({ addBase }) => addBase({ ":root": variaveis(false), ".dark": variaveis(true) }))],
} satisfies Config;
