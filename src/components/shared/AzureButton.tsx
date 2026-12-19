export interface AzureButtonProps {
    voice_text?: string;
    button_text: string | undefined;
    parentFunc: (selected_text: string) => void
    selected?: boolean;   // this is the student's answer: blue, with a ring
    dimmed?: boolean;     // another button is the answer: faded, but still clickable to change it
}

// A Button Select (format 3) button. It shrinks a little while pressed; the chosen one stands out.
export const AzureButton = ({ button_text, parentFunc, selected = false, dimmed = false }: AzureButtonProps) => {
    const look = selected
        ? 'bg-blue-600 text-white ring-4 ring-blue-300 shadow-lg scale-105 hover:bg-blue-700'
        : `bg-amber-700 text-white hover:bg-amber-900 ${dimmed ? 'opacity-50 hover:opacity-100' : ''}`

    return (
        <button
            type='button'
            aria-pressed={selected}
            onClick={() => parentFunc(button_text ?? '')}
            className={`inline-flex items-center px-2 py-1 rounded-md transition duration-150 active:scale-90 ${look}`}
        >
            {button_text}
        </button>
    )
}
