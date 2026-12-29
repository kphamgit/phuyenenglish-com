import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useEffect, useState } from "react";
import clsx from "clsx";
import { playWord } from "../../shared/wordAudio";

/*
export interface ItemProps {
  id: string;
  label: string;
  disable?: boolean;
  parent_function?: (item_id: string) => void;
}
*/

export interface SortableItemProps {
  id: string;
  label: string;
  language: string;
  disable?: boolean;
  parent_function?: (item_id: string) => void;
  big?: boolean; // letter chips: a big square with a large letter
}

// A letter chip: a 2.75rem square with a large letter (its button fills the square, so the whole
// square is the click target).
const BIG_CHIP = "h-11 w-11 rounded-lg text-2xl font-semibold shadow-sm";


export function Item(props: SortableItemProps) {
  const { id, label,  disable } = props;

  const [disableState, setDisableState] = useState(disable);

  useEffect(() => {
    setDisableState(disable);
  }, [disable]);

  const handleClick = () => {
    //console.log("in Item handleClick, item id = ", id);
    props.parent_function?.(id);
  };

 return <button 
   className={clsx(
    props.big ? BIG_CHIP : "px-4 py-2 rounded",
    disableState ? "bg-gray-400 text-gray-400 cursor-not-allowed" : "bg-green-400 hover:bg-green-500"
   )}
  //return <button className="flex flex-row justify-center bg-red-300 m-1 p-2 rounded-md" 
  
    onClick={handleClick} 
    disabled={disableState}
    >
     {label}
    </button>;
  //return <div style={style}>item id = {id} {label}</div>;
}

// return <button disabled={disable} style={style}>item id = {id} {label}</button>;


export default function SortableItem(props: SortableItemProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    
   
  } = useSortable({ id: props.id , disabled: props.disable});

  
  const handleItemClick = () => {
    //console.log("in SortableItem handleItemClick, item id = ", props.id);
   //console.log("in SortableItem handleItemClick, item id = ", props.id);
    //console.log("in SortableItem handleItemClick, calling parent function from container");
    //console.log("******* Playing audio for label: ", props.label);
    // console.log("******* Playing audio for label: ", props.label, " language: ", props.language);
    playWord(props.label, { language: props.language });
    props.parent_function?.(props.id);
    //setDestination((prev) => [...prev, item]);
    // find the item in the source array using its array index and set its isActive to false
    //setSource((prev) => prev.map((s) => (s.id === item.id ? {...s, isActive: false} : s)));
  };
  

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    touchAction: "none",
  };

  return (
    <div ref={setNodeRef} 
      style={style} 
      {...attributes} 
      {...listeners}
      //onClick={(e) => handleAddItem()}
      className={`${props.big ? `${BIG_CHIP} flex` : "px-3 py-2 rounded"} ${
        props.disable
          ? "bg-gray-400 text-gray-500 cursor-not-allowed"
          : "bg-green-400 hover:bg-green-500"
      }`}
      >
      <button id={props.id} disabled={props.disable} onClick={handleItemClick}
        className={props.big ? "h-full w-full" : undefined}>{props.label}</button>
    </div>
  );
}

/*
return (
    <div ref={setNodeRef} 
      style={style} 
      {...attributes} 
      {...listeners}
      //onClick={(e) => handleAddItem()}
      className="flex flex-row p-1 bg-amber-500 justify-center mx-1 rounded-md"
      >
      <Item id={props.id} label={props.label} disable={props.disable} parent_function={handleItemClick} />
    </div>
  );
*/

/*
return (
    <div ref={setNodeRef} 
      style={style} 
      {...attributes} 
      {...listeners}
      //onClick={(e) => handleAddItem()}
      className="flex flex-row p-1 bg-amber-500 justify-center mx-1 rounded-md"
      >
      <button id={props.id} onClick={handleItemClick}>{props.label}</button>
    </div>
  );
*/

