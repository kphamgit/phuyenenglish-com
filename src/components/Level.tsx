import "../styles/Note.css"

export interface CategoryProps {
    id: number,
    name: string
    category_number: number
    description?: string  // what the category covers (teacher app → Categories); "" = none
}

export interface LevelProps {
        id: number;
        level_number: number;
        name: string;
        description?: string; // what the level covers (teacher app → Levels); "" = none
        categories: CategoryProps[];
}

function Level({ level_number, name }: LevelProps) {
    //const formattedDate = new Date(created_at).toLocaleDateString("en-US")

    return (
        <div className="note-container">
            <p className="note-title">{name}</p>
            <p className="note-content">{level_number}</p>
        </div>
    );
}

export default Level