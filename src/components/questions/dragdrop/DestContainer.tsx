
import { useDroppable } from "@dnd-kit/core";
import clsx from "clsx";
import {
    horizontalListSortingStrategy,
  SortableContext,
} from "@dnd-kit/sortable";

import SortableItem from "./SortableItem"
import { type SortableItemProps } from "./SortableItem";

interface ContainerProps {
  id: string;
  items: SortableItemProps[];
  parent_function?: (item_id: string, container_id: string) => void;
  big?: boolean; // letter chips: draw each chip as a big square
}

export default function DestinationContainer(props: ContainerProps) {
  const { id, items, parent_function, big } = props;
 

  const { setNodeRef } = useDroppable({
    id
  });

  const handdleSortableItemClick = (item_id: string) => {
   // console.log("in container, handdleSortableItemClick item id=", item_id);
   // console.log("in handdleSortableItemClick container  id=", id);
    //look for item in items array
    //const the_item = items.find((item) => item.id === item_id);
    //console.log("found item =", the_item, "in container");
    //console.log("in container, handdleSortableItemClick calling parent function from App.tsx");
    parent_function?.(item_id, id);
  };

  return (
    <SortableContext
      id={id}
      items={items}
      strategy={horizontalListSortingStrategy}
    >
     
      <div ref={setNodeRef} 
   className={clsx(
    "flex flex-row m-10 p-1 flex-wrap justify-start bg-gray-100 w-full",
    big ? "min-h-13 gap-1.5" : "h-12 gap-1",
    " border-b-2 border-gray-400", // Add bottom border
    id === "destination_container" ? "bg-gray-100" : "bg-cyan-100"
  )}
        >
        
        {items.map((item) => { 
          //console.log("container id = ", id, "key = item id=", item.id);
          return (
          <SortableItem key={item.id} id={item.id} label={item.label} language={item.language} disable={item.disable} parent_function={handdleSortableItemClick} big={big} />
        )}
        
        )
        }
      </div>
    </SortableContext>
  );
}

//<SortableItem key={id} id={id} label='my lab' />